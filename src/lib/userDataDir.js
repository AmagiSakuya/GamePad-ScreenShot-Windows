'use strict'

/**
 * 便携数据目录：把 Chromium 的 userData 从 %APPDATA% 挪到程序目录下的 `.appdata`。
 *
 * 动机是「别让应用往 C 盘写东西」。应用本来就是便携 zip 分发（win.target 只有
 * dir，没有安装器），解压到哪由用户决定；配置和热更新也早就落在程序目录
 * （见 configLoader.js 与 apply-update.js），所以「程序目录可写」本来就是前提，
 * 这里没有新增要求。
 *
 * ⚠ 调用时机是硬约束，两条都已实测：
 *
 * 1) 必须在 app 的 ready 事件之前。Electron 文档要求如此，实测 requestSingleInstanceLock()
 *    建出的 lockfile 确实落在新目录里。
 *
 * 2) 必须早于任何一次 getPath 调用，特别是 require('electron-log')。
 *    **第一次** app.getPath(...) 会把派生路径钉住，之后的 setPath 改不动它。
 *    electron-log 在加载那一刻就会读 app.getPath('logs') 和 app.getPath('userData')
 *    来定日志路径，所以它必须排在这次 setPath 之后。
 *    实测：在 setPath 之前碰一次路径，%APPDATA%\<name> 下就会多出真实目录；
 *    严格做到「setPath 之前零 getPath 调用」时，连 app.getPath('logs') 也会正确
 *    指向新目录。
 *
 * 已知残留：即使一切正确，Electron 仍会创建 %APPDATA%\<name>\Dictionaries 这个
 * **空目录**。实测 0 个文件、0 字节，不占空间，去不掉，可以无视。
 */

const fs = require('fs')
const path = require('path')
const { app } = require('electron')

const DIR_NAME = '.appdata'

/**
 * 目标目录 = 「应用运行根目录」下的 .appdata。
 *
 * 打包后 process.execPath 是 <安装目录>\xxx.exe，同级就是安装目录。
 * 开发环境 process.execPath 是 node_modules\electron\dist\electron.exe，往那里塞
 * 数据目录不合适（npm ci 会清掉），所以退回 app.getAppPath()——开发时它是
 * dist_electron，已在 .gitignore 里。
 */
function resolveTarget() {
  const root = app.isPackaged ? path.dirname(process.execPath) : app.getAppPath()
  return path.join(root, DIR_NAME)
}

/** 真写一个文件再删掉：只 mkdir 成功不代表能写（Program Files 就是这种） */
function isWritable(dir) {
  const probe = path.join(dir, `.write-probe-${process.pid}`)
  try {
    fs.writeFileSync(probe, 'x')
    fs.unlinkSync(probe)
    return true
  } catch (error) {
    return false
  }
}

/**
 * @returns {{ target: string, applied: boolean, reason: string }}
 *   applied=false 时调用方应当继续用默认 %APPDATA%，不要把失败当致命错误：
 *   安装在需要提权的目录时，回退到 AppData 是唯一能起来的选择。
 */
function applyPortableUserData() {
  const target = resolveTarget()
  const result = { target, applied: false, reason: '' }

  try {
    // setPath 对不存在的目录会直接抛异常，必须先建好
    fs.mkdirSync(target, { recursive: true })
  } catch (error) {
    result.reason = `创建目录失败: ${error.message}`
    return result
  }

  if (!isWritable(target)) {
    result.reason = '目录不可写（应用可能装在需要提权的目录）'
    return result
  }

  try {
    app.setPath('userData', target)
    result.applied = true
  } catch (error) {
    result.reason = `setPath 失败: ${error.message}`
  }
  return result
}

module.exports = { applyPortableUserData }