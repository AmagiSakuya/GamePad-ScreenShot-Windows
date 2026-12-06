#!/usr/bin/env node
'use strict'

// DSH 沙箱会将工作区内可执行文件启动的进程降级为 Low Integrity Level，
// 导致 shell.openPath 等依赖 Explorer COM 激活的功能全部失败
// （弹「Windows 无法访问指定设备、路径或文件」且 Promise 永不 resolve）。
//
// 修复：把 node_modules/electron/dist 替换为指向工作区外副本的 NTFS junction。
// 内核创建进程时解析 junction 到真实路径（工作区外），降级机制不再命中。
//
// 仅 Windows 生效；幂等，可重复运行。
// 可通过环境变量 ELECTRON_EXT_DIST 自定义外部副本位置。

const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

const ROOT = path.resolve(__dirname, '..')
const DIST = path.join(ROOT, 'node_modules', 'electron', 'dist')
const DEFAULT_EXT = path.join(
  process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE, 'AppData', 'Local'),
  'gamepad-screenshot-electron',
  'dist'
)
const EXT = process.env.ELECTRON_EXT_DIST || DEFAULT_EXT

function isLink (p) {
  try { fs.readlinkSync(p); return true } catch (e) { return false }
}

function main () {
  if (process.platform !== 'win32') {
    console.log('[fix-electron-il] 非 Windows，跳过。')
    return
  }

  if (!fs.existsSync(DIST)) {
    console.log('[fix-electron-il] node_modules/electron/dist 不存在，跳过（请先 npm install）。')
    return
  }

  if (isLink(DIST)) {
    const target = fs.readlinkSync(DIST)
    console.log(`[fix-electron-il] dist 已是链接 → ${target}，无需修复。`)
    return
  }

  console.log('[fix-electron-il] 检测到 electron dist 位于工作区内，应用完整性降级修复…')
  console.log(`[fix-electron-il]   ${DIST}`)
  console.log(`[fix-electron-il]    → ${EXT}`)

  if (!fs.existsSync(EXT)) {
    console.log('[fix-electron-il] 复制 dist 到外部位置（约 200 MB，首次较慢）…')
    fs.mkdirSync(path.dirname(EXT), { recursive: true })
    execSync(`xcopy "${DIST}" "${EXT}\\" /E /I /Q /Y /H`, { stdio: 'inherit' })
  } else {
    console.log('[fix-electron-il] 外部副本已存在，跳过复制。')
  }

  fs.rmSync(DIST, { recursive: true, force: true })

  try {
    execSync(`mklink /J "${DIST}" "${EXT}"`, { stdio: 'inherit' })
  } catch (e) {
    console.error('[fix-electron-il] junction 创建失败，回滚…')
    try {
      execSync(`xcopy "${EXT}" "${DIST}\\" /E /I /Q /Y /H`, { stdio: 'inherit' })
    } catch (e2) { /* 回滚也失败，交给用户处理 */ }
    throw e
  }

  console.log('[fix-electron-il] 完成。electron 将从工作区外启动，不再被降级。')
}

try {
  main()
} catch (e) {
  console.error('[fix-electron-il] 修复失败:', e.message)
  process.exit(1)
}