// 等页面加载结束再申请空闲时间。没有空闲回调的浏览器稍后执行，离开页面时可以取消。
export function afterPageIdle(task:()=>void){
  let cancel:()=>void
  function schedule(){
    if(typeof window.requestIdleCallback==='function'){
      const id=window.requestIdleCallback(task)
      cancel=()=>window.cancelIdleCallback(id)
    }else{
      const id=window.setTimeout(task,600)
      cancel=()=>window.clearTimeout(id)
    }
  }
  if(document.readyState==='complete')schedule()
  else window.addEventListener('load',schedule,{once:true})
  return ()=>{
    window.removeEventListener('load',schedule)
    cancel?.()
  }
}
