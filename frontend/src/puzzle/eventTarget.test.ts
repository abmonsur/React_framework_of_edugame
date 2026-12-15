import { expect, it } from "vitest";
import { nearestTarget, lineRadius } from "./eventTarget";

const holder={left:80,top:60,right:220,bottom:140};
const line={start:{x:0,y:100},end:{x:300,y:100}};
const target={key:"a",holder,line};

it("accepts the entire holder, including corners, edges and child areas",()=>{
  for (const x of [80,81,120,150,219,220]) for (const y of [60,61,100,139,140]) {
    expect(nearestTarget({x,y},[target])).toBe("a");
  }
  expect(nearestTarget({x:150,y:55},[target])).toBeNull();
});
it("uses a bounded screen-space corridor along horizontal, vertical and diagonal lines",()=>{
  for (const x of [0,10,55,235,290,300]) {
    expect(nearestTarget({x,y:100+lineRadius},[target])).toBe("a");
    expect(nearestTarget({x,y:100+lineRadius+1},[target])).toBeNull();
  }
  expect(nearestTarget({x:330,y:100},[target])).toBeNull();
  for (const end of [{x:0,y:500},{x:400,y:500},{x:400,y:-500}]) {
    expect(nearestTarget({x:end.x/2+10,y:end.y/2},[{key:"b",line:{start:{x:0,y:0},end}}])).toBe("b");
  }
});
it("chooses one nearest connection regardless of DOM order and prioritizes a holder",()=>{
  const near={key:"b",line:{start:{x:0,y:113},end:{x:300,y:113}}};
  for (const targets of [[near,target],[target,near]]) {
    expect(nearestTarget({x:40,y:110},targets)).toBe("b");
    expect(nearestTarget({x:40,y:103},targets)).toBe("a");
    expect(nearestTarget({x:150,y:113},targets)).toBe("a");
  }
  expect(nearestTarget({x:30,y:20},[])).toBeNull();
});
