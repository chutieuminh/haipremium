import { Fragment } from 'react';
import './styles/description-text.css';

// Render a small, safe formatting vocabulary as React nodes, never raw HTML.
function inline(text,depth=0) {
  if(depth>5)return text;
  const pattern=/(\*\*([^*\n]+)\*\*|__([^_\n]+)__|~~([^~\n]+)~~|\*([^*\n]+)\*)/g;
  const result=[];let last=0;
  for(const match of text.matchAll(pattern)) {
    if(match.index>last)result.push(text.slice(last,match.index));
    const Tag=match[2]?'strong':match[3]?'u':match[4]?'s':'em';
    result.push(<Tag key={match.index}>{inline(match[2]||match[3]||match[4]||match[5],depth+1)}</Tag>);
    last=match.index+match[0].length;
  }
  if(last<text.length)result.push(text.slice(last));
  return result;
}

export default function DescriptionText({value,className=''}) {
  const lines=String(value??'').replace(/\r\n/g,'\n').split('\n');
  const blocks=[];
  for(let i=0;i<lines.length;){
    const line=lines[i];
    if(!line.trim()){i++;continue;}
    const list=line.match(/^\s*(?:([-*])|(\d+)\.)\s+(.+)$/);
    if(list){const ordered=Boolean(list[2]),items=[],start=i;while(i<lines.length){const match=lines[i].match(/^\s*(?:([-*])|(\d+)\.)\s+(.+)$/);if(!match||Boolean(match[2])!==ordered)break;items.push(<li key={i}>{inline(match[3])}</li>);i++;}const Tag=ordered?'ol':'ul';blocks.push(<Tag key={start}>{items}</Tag>);continue;}
    const heading=line.match(/^#{1,3}\s+(.+)$/);
    if(heading)blocks.push(<h4 key={i}>{inline(heading[1])}</h4>);
    else blocks.push(<p key={i}>{inline(line)}</p>);
    i++;
  }
  return <div className={`hp-description-text ${className}`}>{blocks.map((block,i)=><Fragment key={i}>{block}</Fragment>)}</div>;
}
