#!/usr/bin/env node
// Token and time metrics for one UI team run, read from the Claude Code session transcripts.
//
//   node .claude/skills/build-ui/run-metrics.mjs --since <ISO time the run started> [--append <metrics.md>]
//
// --since    only count agents that started at or after this time, and lead activity from then on
// --session  session id to read; default is the most recently written session of this project
// --project  project root the session ran in; default is the working directory
// --append   also append the table to this file
//
// Reads only. Fresh input is uncached input plus cache writes: what the model was sent new.
// Cache read is context sent again from the prompt cache. Output is what the transcript records,
// which is a lower bound for streamed responses.

import { appendFileSync, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const flag = (name) => {
  const at = args.indexOf(`--${name}`);
  return at === -1 ? undefined : args[at + 1];
};

const fail = (message) => {
  console.error(`run-metrics: ${message}`);
  process.exit(1);
};

const sinceArg = flag('since');
const since = sinceArg ? Date.parse(sinceArg) : 0;
if (sinceArg && Number.isNaN(since)) fail(`--since is not a time: ${sinceArg}`);

const projectRoot = resolve(flag('project') || process.cwd());
const configDir = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
const transcriptDir = join(configDir, 'projects', projectRoot.replace(/[^a-zA-Z0-9]/g, '-'));
if (!existsSync(transcriptDir)) fail(`no transcripts for this project at ${transcriptDir}`);

let session = flag('session');
if (!session) {
  const newest = readdirSync(transcriptDir)
    .filter((name) => name.endsWith('.jsonl'))
    .map((name) => ({ name, modified: statSync(join(transcriptDir, name)).mtimeMs }))
    .sort((a, b) => b.modified - a.modified)[0];
  if (!newest) fail(`no session transcripts in ${transcriptDir}`);
  session = newest.name.replace(/\.jsonl$/, '');
}

// One transcript file: every API response once, keyed by message id.
function readTranscript(file, from) {
  const responses = new Map();
  let first = Infinity;
  let last = 0;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const time = Date.parse(entry.timestamp);
    if (Number.isNaN(time) || time < from) continue;
    first = Math.min(first, time);
    last = Math.max(last, time);
    const message = entry.message;
    if (entry.type !== 'assistant' || !message || !message.usage) continue;
    const key = message.id || entry.uuid;
    const usage = message.usage;
    const seen = responses.get(key) || { fresh: 0, cacheRead: 0, output: 0, model: '' };
    responses.set(key, {
      fresh: Math.max(seen.fresh, (usage.input_tokens || 0) + (usage.cache_creation_input_tokens || 0)),
      cacheRead: Math.max(seen.cacheRead, usage.cache_read_input_tokens || 0),
      output: Math.max(seen.output, usage.output_tokens || 0),
      model: message.model || seen.model,
    });
  }
  const total = { calls: responses.size, fresh: 0, cacheRead: 0, output: 0, model: '', first, last };
  for (const response of responses.values()) {
    total.fresh += response.fresh;
    total.cacheRead += response.cacheRead;
    total.output += response.output;
    total.model = response.model || total.model;
  }
  return total;
}

const leadFile = join(transcriptDir, `${session}.jsonl`);
if (!existsSync(leadFile)) fail(`no transcript for session ${session}`);
const lead = readTranscript(leadFile, since);

const agents = [];
const agentDir = join(transcriptDir, session, 'subagents');
if (existsSync(agentDir)) {
  for (const name of readdirSync(agentDir).filter((entry) => entry.endsWith('.meta.json'))) {
    const transcript = join(agentDir, name.replace(/\.meta\.json$/, '.jsonl'));
    if (!existsSync(transcript)) continue;
    let meta = {};
    try {
      meta = JSON.parse(readFileSync(join(agentDir, name), 'utf8'));
    } catch {
      // A broken meta file still leaves a usable transcript.
    }
    const usage = readTranscript(transcript, 0);
    if (!usage.calls || usage.first < since) continue;
    agents.push({ name: meta.name || meta.agentType || 'unnamed', type: meta.agentType || '', task: meta.description || '', ...usage });
  }
}
agents.sort((a, b) => a.first - b.first);

const number = (value) => value.toLocaleString('en-US');
const minutes = (from, to) => (to > from ? ((to - from) / 60000).toFixed(1) : '0.0');
const clock = (time) => (Number.isFinite(time) && time ? new Date(time).toISOString().slice(11, 16) : '');

const sum = (key) => agents.reduce((total, agent) => total + agent[key], 0);
const runStart = Math.min(lead.first, ...agents.map((agent) => agent.first));
const runEnd = Math.max(lead.last, ...agents.map((agent) => agent.last));

const lines = [
  '',
  '## Tokens and time',
  '',
  `Session \`${session}\`${sinceArg ? `, counted from ${sinceArg}` : ''}. Fresh input is uncached input plus cache writes; output is a lower bound.`,
  '',
  '| Agent | Type | Task | Model | Started (UTC) | Minutes | API calls | Fresh input | Cache read | Output |',
  '|---|---|---|---|---|---|---|---|---|---|',
  ...agents.map(
    (agent) =>
      `| ${agent.name} | ${agent.type} | ${agent.task.replace(/\|/g, '/')} | ${agent.model} | ${clock(agent.first)} | ${minutes(agent.first, agent.last)} | ${agent.calls} | ${number(agent.fresh)} | ${number(agent.cacheRead)} | ${number(agent.output)} |`,
  ),
  `| team-lead | main session | | ${lead.model} | ${clock(lead.first)} | ${minutes(lead.first, lead.last)} | ${lead.calls} | ${number(lead.fresh)} | ${number(lead.cacheRead)} | ${number(lead.output)} |`,
  '',
  `- Wall clock: ${minutes(runStart, runEnd)} minutes`,
  `- Agents spawned: ${agents.length} (${[...new Set(agents.map((agent) => agent.name))].join(', ') || 'none found'})`,
  `- Fresh input, teammates: ${number(sum('fresh'))}; with the lead: ${number(sum('fresh') + lead.fresh)}`,
  `- Cache read, teammates: ${number(sum('cacheRead'))}; with the lead: ${number(sum('cacheRead') + lead.cacheRead)}`,
  `- Agent minutes, teammates: ${agents.reduce((total, agent) => total + (agent.last - agent.first) / 60000, 0).toFixed(1)}`,
  '',
];

if (!agents.length) lines.push('No teammate transcripts were found for this session, so only the lead is counted.', '');

const report = lines.join('\n');
const appendTo = flag('append');
if (appendTo) appendFileSync(resolve(appendTo), report);
process.stdout.write(report);
