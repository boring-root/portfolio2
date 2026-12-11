#!/usr/bin/env node
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const readmePath = resolve(root, 'README.md')

let md
try {
  md = readFileSync(readmePath, 'utf8')
} catch {
  console.error(`docs:check: cannot read ${readmePath}`)
  process.exit(1)
}

const errors = []
const lines = md.split('\n')

let fences = 0
for (const line of lines) {
  if (line.trimStart().startsWith('```')) fences += 1
}
if (fences % 2 !== 0) {
  errors.push(`Unbalanced code fences (${fences} markers, expected an even number).`)
}

const slug = (text) =>
  text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/ /g, '-')

const headings = new Set(
  lines
    .filter((line) => /^#{1,6}\s+/.test(line))
    .map((line) => slug(line.replace(/^#{1,6}\s+/, ''))),
)

const anchors = new Set([...md.matchAll(/\]\(#([^)\s]+)\)/g)].map((m) => m[1]))
for (const anchor of anchors) {
  if (!headings.has(anchor)) {
    errors.push(`Anchor has no matching heading: #${anchor}`)
  }
}

const pathPattern = /`((?:src|public|scripts)\/[^`\s]+)`/g
for (const match of md.matchAll(pathPattern)) {
  const path = match[1].replace(/[.,;:]+$/, '')
  if (!existsSync(resolve(root, path))) {
    errors.push(`Referenced path does not exist: ${path}`)
  }
}

const rootFiles = [
  'AGENTS.md',
  'README.md',
  'astro.config.mjs',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
]
for (const file of rootFiles) {
  const mentioned = new RegExp('`' + file.replace(/[.]/g, '\\.') + '`').test(md)
  if (mentioned && !existsSync(resolve(root, file))) {
    errors.push(`Referenced root file does not exist: ${file}`)
  }
}

if (errors.length > 0) {
  console.error(`docs:check failed with ${errors.length} issue(s):\n`)
  for (const error of errors) console.error(`  - ${error}`)
  process.exit(1)
}

console.log(
  `docs:check passed — ${headings.size} headings, ${anchors.size} anchors, ` +
    `${fences / 2} code blocks, all referenced paths exist.`,
)
