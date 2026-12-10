import { useRef } from 'react';
import { Bold, Italic, Underline, Strikethrough, List, ListOrdered, Heading2, Eraser } from 'lucide-react';
import DescriptionText from '../../catalog/DescriptionText';

export default function PackageDescriptionEditor({value,onChange}) {
  const input=useRef(null);
  const apply=(kind,marker)=>{
    const el=input.current;if(!el)return;
    const start=el.selectionStart,end=el.selectionEnd,text=value||'';
    let next,selectionStart=start,selectionEnd=end;
    if(kind==='wrap') {
      const selected=text.slice(start,end);
      const replacement=selected.split('\n').map(line=>!line&&selected?line:line.startsWith(marker)&&line.endsWith(marker)&&line.length>marker.length*2?line.slice(marker.length,-marker.length):marker+line+marker).join('\n');
      next=text.slice(0,start)+replacement+text.slice(end);
      selectionStart=selected?start:start+marker.length;selectionEnd=selected?start+replacement.length:selectionStart;
    } else {
      const from=start===0?0:text.lastIndexOf('\n',start-1)+1;
      const lineEnd=text.indexOf('\n',end);const to=lineEnd===-1?text.length:lineEnd;
      const selected=text.slice(from,to);
      let replacement;
      if(kind==='clear')replacement=selected.replace(/^\s*(?:#{1,3}|[-*]|\d+\.)\s+/gm,'').replace(/\*\*([^*\n]+)\*\*|__([^_\n]+)__|~~([^~\n]+)~~|\*([^*\n]+)\*/g,(_,a,b,c,d)=>a||b||c||d);
      else replacement=selected.split('\n').map((line,i)=>`${kind==='number'?`${i+1}. `:marker}${line.replace(/^\s*(?:#{1,3}|[-*]|\d+\.)\s+/,'')}`).join('\n');
      next=text.slice(0,from)+replacement+text.slice(to);selectionStart=from;selectionEnd=from+replacement.length;
    }
    onChange(next);
    window.requestAnimationFrame(()=>{if(input.current){input.current.focus();input.current.setSelectionRange(selectionStart,selectionEnd);}});
  };
  const tools=[[Bold,'In đậm','wrap','**'],[Italic,'In nghiêng','wrap','*'],[Underline,'Gạch chân','wrap','__'],[Strikethrough,'Gạch ngang','wrap','~~'],[Heading2,'Tiêu đề','line','## '],[List,'Danh sách','line','- '],[ListOrdered,'Đánh số','number',''],[Eraser,'Bỏ định dạng','clear','']];
  return <div className="hp-desc-editor">
    <div className="hp-desc-toolbar" role="toolbar" aria-label="Định dạng mô tả gói">{tools.map(([Icon,label,kind,marker])=><button key={label} type="button" title={label} aria-label={label} onMouseDown={e=>e.preventDefault()} onClick={()=>apply(kind,marker)}><Icon size={17}/></button>)}</div>
    <textarea ref={input} aria-label="Mô tả chi tiết gói" value={value||''} onChange={e=>onChange(e.target.value)} rows={10} placeholder="Nhập quyền lợi, hướng dẫn nâng cấp, lưu ý khi sử dụng..."/>
    <small>Chọn đoạn văn bản rồi bấm công cụ định dạng. Nội dung bên dưới là bản xem trước.</small>
    <div className="hp-desc-preview"><strong>Xem trước</strong>{value?.trim()?<DescriptionText value={value}/>:<span>Chưa có nội dung.</span>}</div>
  </div>;
}
