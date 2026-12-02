'use strict'
const Exporter=(()=>{
  function linkBlob(blob,name){
    const url=URL.createObjectURL(blob)
    const a=document.createElement('a')
    a.href=url;a.download=name
    document.body.append(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  const saveJSON=(data,name)=>linkBlob(new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'}),name)
  const crcTable=Array.from({length:256},(_,i)=>{
    let x=i
    for(let bit=0;bit<8;bit++)x=x&1?0xedb88320^(x>>>1):x>>>1
    return x>>>0
  })
  function zip(files){
    const locals=[],central=[]
    let position=0,centralSize=0
    const utf8=new TextEncoder()
    for(const file of files){
      const name=utf8.encode(file.name), body=file.body
      let crc=0xffffffff
      for(const byte of body)crc=crcTable[(crc^byte)&255]^(crc>>>8)
      crc=(crc^0xffffffff)>>>0
      const local=new Uint8Array(30+name.length), index=new Uint8Array(46+name.length)
      const l=new DataView(local.buffer),c=new DataView(index.buffer)
      l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true)
      l.setUint32(14,crc,true);l.setUint32(18,body.length,true);l.setUint32(22,body.length,true)
      l.setUint16(26,name.length,true);local.set(name,30)
      c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true)
      c.setUint32(16,crc,true);c.setUint32(20,body.length,true);c.setUint32(24,body.length,true)
      c.setUint16(28,name.length,true);c.setUint32(42,position,true);index.set(name,46)
      position+=local.length+body.length;centralSize+=index.length
      locals.push(local,body);central.push(index)
    }
    const end=new DataView(new ArrayBuffer(22))
    end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true)
    end.setUint32(12,centralSize,true);end.setUint32(16,position,true)
    return new Blob([...locals,...central,end.buffer],{type:'application/zip'})
  }
  async function sheets(pages,format,settings,name){
    if(!pages.length)throw new Error('請先生成預覽。')
    await document.fonts.ready
    if(!globalThis.html2canvas)throw new Error('圖片匯出模組未載入，請使用一鍵列印。')
    const landscape=settings.orient==='landscape'
    const size=landscape?[297,210]:[210,297]
    const pdf=format==='pdf'?new globalThis.jspdf.jsPDF({orientation:settings.orient,unit:'mm',format:'a4'}):null
    const images=[]
    for(let i=0;i<pages.length;i++){
      const canvas=await html2canvas(pages[i],{scale:2,backgroundColor:'#fff',logging:false,windowWidth:Math.max(1300,window.innerWidth)})
      if(pdf){
        if(i)pdf.addPage('a4',settings.orient)
        pdf.addImage(canvas.toDataURL('image/jpeg',.94),'JPEG',0,0,...size)
      }else {
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
        images.push({name:'page-'+String(i+1).padStart(2,'0')+'.png',body:new Uint8Array(await blob.arrayBuffer())})
      }
      canvas.width=1;canvas.height=1
    }
    if(pdf)pdf.save(name+'.pdf')
    else if(images.length===1)linkBlob(new Blob([images[0].body],{type:'image/png'}),name+'.png')
    else linkBlob(zip(images),name+'-PNG.zip')
  }
  return {linkBlob,saveJSON,sheets}
})()
