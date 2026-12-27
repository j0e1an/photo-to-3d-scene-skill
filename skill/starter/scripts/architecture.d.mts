export interface Terrace {
  front: '+x'|'-x'|'+z'|'-z'
  width: number
  rows: number
  rowDepth: number
  rowRise: number
  aisles?: number
  seatWidth?: number
  aisleWidth?: number
}
export function repeat(count:number,pitch:number,place:(offset:number,index:number)=>void):void
export function terraces(box:(w:number,h:number,d:number,color:number,x:number,y:number,z:number)=>void,spec:Terrace,seating?:boolean,detailed?:boolean):void
export interface Bay {width:number;height:number;depth:number;count:number;axis?:'x'|'y';thickness?:number;color?:number}
export function bay(box:Parameters<typeof terraces>[0], spec:Bay):void
