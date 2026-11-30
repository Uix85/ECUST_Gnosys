// 职责：配置 Vue 编译、开发资源服务和生产清单。
import { fileURLToPath } from 'node:url'  // 注：引入此文件依赖的模块 node:url
import vue from '@vitejs/plugin-vue'  // 注：引入此文件依赖的模块 @vitejs/plugin-vue
import { defineConfig } from 'vite'  // 注：引入此文件依赖的模块 vite

export default defineConfig(({ command }) => ({  // 注：将「导出」传入当前表达式
  plugins: [vue()],  // 注：提供字段「plugins」
  base: command === 'build' ? '/ui-assets/' : '/',  // 注：提供字段「地址前缀」
  server: {  // 注：提供字段「server」
    host: '127.0.0.1',  // 注：提供字段「主机」
    port: 5173,  // 注：提供字段「端口」
    strictPort: true,  // 注：提供字段「strictPort」
    cors: { origin: /^http:\/\/127\.0\.0\.1:\d+$/ },  // 注：提供字段「cors」
  },  // 注：结束当前语法块、列表或调用
  build: {  // 注：提供字段「build」
    manifest: true,  // 注：提供字段「manifest」
    rollupOptions: {  // 注：提供字段「rollupOptions」
      input: fileURLToPath(new URL('./src/app/main.ts', import.meta.url)),  // 注：提供字段「输入项」
    },  // 注：结束当前语法块、列表或调用
  },  // 注：结束当前语法块、列表或调用
}))  // 注：结束当前语法块、列表或调用
