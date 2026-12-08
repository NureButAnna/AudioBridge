import { useEffect, useRef, useState, type SyntheticEvent, type MutableRefObject } from 'react';
import { Maximize2, Pause, Play, Volume2, VolumeX, Music2 } from 'lucide-react';
import { formatDuration } from '../lib/format';

interface Props {
  src: string;
  type: 'video' | 'audio';
  title: string;
  duration: number;
  caption: string;
  onPositionChange: (seconds: number) => void;
  seekRef: MutableRefObject<((ms: number) => void) | null>;
}

/** Figma S14–S17 player: controls remain functional for video and audio. */
export default function ProjectMediaPlayer({src,type,title,duration,caption,onPositionChange,seekRef}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const outerRef = useRef<HTMLDivElement>(null);
  const [playing,setPlaying] = useState(false);
  const [muted,setMuted] = useState(false);
  const [position,setPosition] = useState(0);
  const [mediaDuration,setMediaDuration] = useState(duration);
  const [playbackError,setPlaybackError]=useState(false);
  const activeMedia=()=>type==='video'?videoRef.current:audioRef.current;
  useEffect(()=>{
    seekRef.current=(ms:number)=>{const element=activeMedia();if(element){element.currentTime=ms/1000;setPosition(ms/1000);onPositionChange(ms/1000);}};
    return ()=>{seekRef.current=null;};
  },[seekRef,type,onPositionChange]);
  useEffect(()=>{setMediaDuration(duration);setPosition(0);setPlaying(false);setPlaybackError(false);},[duration,src]);
  const updateTime=(time:number)=>{setPosition(time);onPositionChange(time);};
  const toggle=async()=>{const element=activeMedia();if(!element)return;try{if(element.paused)await element.play();else element.pause();}catch{setPlaying(false);}};
  const onSeek=(seconds:number)=>{const element=activeMedia();if(element)element.currentTime=seconds;updateTime(seconds);};
  const toggleMute=()=>{const element=activeMedia();if(!element)return;element.muted=!element.muted;setMuted(element.muted);};
  const fullscreen=()=>{const node=outerRef.current;if(!node)return;if(document.fullscreenElement)void document.exitFullscreen();else void node.requestFullscreen?.();};
  const controls=<div className="flex h-[56px] items-center gap-3 bg-[#202738] px-4 text-white">
    <button type="button" aria-label={playing?'Призупинити':'Відтворити'} onClick={()=>void toggle()} className="rounded-md p-1 hover:bg-white/15">{playing?<Pause size={17}/>:<Play size={17}/>}</button>
    <span className="shrink-0 font-mono text-[11px]">{formatDuration(position)} / {formatDuration(mediaDuration)}</span>
    <input aria-label="Позиція відтворення" className="player-progress min-w-0 flex-1" type="range" min={0} max={Math.max(1,mediaDuration)} step={0.1} value={Math.min(position,Math.max(1,mediaDuration))} onChange={e=>onSeek(Number(e.target.value))} style={{background:`linear-gradient(to right, #ba8de2 ${Math.min(100,position/Math.max(1,mediaDuration)*100)}%, #62687a 0%)`}} />
    <button type="button" aria-label={muted?'Увімкнути звук':'Вимкнути звук'} onClick={toggleMute} className="rounded-md p-1 hover:bg-white/15">{muted?<VolumeX size={17}/>:<Volume2 size={17}/>}</button>
    <button type="button" aria-label="На весь екран" onClick={fullscreen} className="rounded-md p-1 hover:bg-white/15"><Maximize2 size={16}/></button>
  </div>;
  const handlers={onTimeUpdate:(event:SyntheticEvent<HTMLMediaElement>)=>updateTime(event.currentTarget.currentTime),onLoadedMetadata:(event:SyntheticEvent<HTMLMediaElement>)=>{const value=event.currentTarget.duration;if(Number.isFinite(value)&&value>0)setMediaDuration(value);},onPlay:()=>setPlaying(true),onPause:()=>setPlaying(false),onEnded:()=>setPlaying(false),onError:()=>{setPlaying(false);setPlaybackError(true);}};
  return <div ref={outerRef} className="overflow-hidden rounded-[14px] bg-[#202738]">
    <div className="relative flex h-[260px] items-center justify-center overflow-hidden sm:h-[330px]">
      {type==='video' ? <video ref={videoRef} src={src} playsInline preload="metadata" className="h-full w-full object-cover" aria-label={title} {...handlers}/> : <div className="flex h-full w-full items-center justify-center"><audio ref={audioRef} src={src} preload="metadata" {...handlers}/><div className="grid h-24 w-24 place-items-center rounded-3xl bg-[#394267] text-[#bd96e6]"><Music2 size={46}/></div></div>}
      {playbackError&&<div role="alert" className="absolute inset-0 z-10 flex items-center justify-center bg-[#202738]/90 px-6 text-center text-sm text-white">Не вдалося відтворити медіа. Перевірте доступ до FastAPI, сесію та формат файлу.</div>}
      {!playing&&!playbackError&&<button type="button" aria-label="Відтворити медіа" onClick={()=>void toggle()} className="absolute inset-0 grid place-items-center bg-black/5"><span className="grid h-12 w-12 place-items-center rounded-full bg-[#28324e]/80 text-white opacity-80 transition-opacity hover:opacity-100"><Play size={22}/></span></button>}
      {caption&&<div className="pointer-events-none absolute bottom-6 left-4 right-4 text-center"><span className="inline-block max-w-[90%] rounded-md bg-[#202738]/90 px-4 py-2 text-sm leading-relaxed text-white">{caption}</span></div>}
    </div>
    {controls}
  </div>;
}
