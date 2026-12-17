const backend=process.env.API_ORIGIN || 'http://127.0.0.1:8001'
export default {output:'standalone',poweredByHeader:false,turbopack:{root:process.cwd()},
async redirects(){return [['/','/dashboard'],['/tasks','/ai-testcase/tasks'],['/generate','/ai-testcase/generate'],['/task/:id','/ai-testcase/task/:id'],['/config-center','/config-center/ai']].map(([source,destination])=>({source,destination,permanent:false}))},
async rewrites(){return ['api','uploads'].map(prefix=>({source:'/'+prefix+'/:path*',destination:backend+'/'+prefix+'/:path*'}))}
}
