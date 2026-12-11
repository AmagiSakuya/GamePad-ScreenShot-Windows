const { defineConfig } = require('@vue/cli-service')
const path = require('path')

module.exports = defineConfig({
  transpileDependencies: true,
  configureWebpack: {
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src')
      },
      fallback: {
        "path": require.resolve("path-browserify"),
        "fs": false,
        "crypto": false,
        "stream": false,
        "assert": false,
        "http": false,
        "https": false,
        "os": false,
        "url": false
      }
    }
  },
  pluginOptions: {
    electronBuilder: {
      preload: 'src/preload.js',
      externals: ['screenshot-desktop', 'node-screenshots'],
      builderOptions: {
        "productName": "Gamepad Full-ScreenShot Tool",
        "win": {
          "icon": "src/gamepad.ico",
          "target": ["dir"]
        },
        asarUnpack: [
          'preload.js',
          'node_modules/screenshot-desktop/**',
          'node_modules/node-screenshots/**',
          // 原生二进制兜底：electron-builder 22 的自动解包检测只认
          // .dll/.exe/.so 和无扩展名二进制，不认 .node。uiohook-napi、
          // node-screenshots-win32-x64-msvc 这类原生包若留在 asar 内，
          // Electron 无法直接从 asar 加载 .node（重定向到 app.asar.unpacked
          // 找不到就抛 ENOENT，启动即弹主进程错误框）。
          '**/*.node'
        ],
        extraResources: [
          {
            from: "src/gamepad.ico",
            to: "./" 
          },
          {
            from: "src/assets/recording.ico",
            to: "./assets/recording.ico" 
          },
          {
            from: "src/screenshot-notification.html",
            to: "./html/screenshot-notification.html" 
          },
          // 内置录制引擎：ffmpeg 必须作为「真实文件」放在 resources 下，
          // 不能打进 asar（子进程要从文件系统启动它）。
          // 体积约 160MB，用户装完即用，不需要另外下载。
          // 热更新包默认排除 ffmpeg/（scripts/release.js 的 PATCH_EXCLUDE_TOP）：
          // 它随完整包发布，客户端已有同一份，补丁包不该重复下发；
          // 某次真改了 ffmpeg.exe 本身时用 `--with-ffmpeg` 塞回补丁包。
          {
            from: "vendor/ffmpeg/ffmpeg.exe",
            to: "./ffmpeg/ffmpeg.exe"
          },
          // 热更新助手：必须以「真实文件」的形式落在 resources 下，
          // 主进程会用它以 ELECTRON_RUN_AS_NODE 启动一个独立进程来替换 app.asar
          {
            from: "scripts/apply-update.js",
            to: "./apply-update.js"
          },
        ]
      }
    }
  }
})
