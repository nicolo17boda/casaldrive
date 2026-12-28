export function signalState(seconds:number,phase:0|1) {
  const local=((seconds+phase*32)%64+64)%64;
  return local<26?'green':local<30?'amber':'red';
}
