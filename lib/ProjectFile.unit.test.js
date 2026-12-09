// SPDX-FileCopyrightText: 2025 Sveriges Television AB
//
// SPDX-License-Identifier: MIT

const fs = require('fs')
const os = require('os')
const path = require('path')

const ProjectFile = require('./ProjectFile')

test('writes the archive to disk', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-pf-'))
  const filePath = path.join(dir, 'workspace.zip')

  const archive = ProjectFile.main.createArchive(filePath)
  archive.zip.file('state.json', '{}', { binary: false })
  await archive.finalize()

  const zip = await ProjectFile.main.readArchive(filePath)
  expect(await zip.files['state.json'].async('text')).toBe('{}')
  fs.rmSync(dir, { recursive: true, force: true })
})

test('does not throw an uncaught error when the archive cannot be written', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-pf-'))
  const filePath = path.join(dir, 'missing-dir', 'workspace.zip')

  const archive = ProjectFile.main.createArchive(filePath)
  archive.zip.file('state.json', '{}', { binary: false })

  await expect(archive.finalize()).resolves.toBeUndefined()
  expect(fs.existsSync(filePath)).toBe(false)
  fs.rmSync(dir, { recursive: true, force: true })
})
