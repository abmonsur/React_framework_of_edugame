import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ConnectionStroke } from "./AllSubmissionsView";

function stroke(colors:string[], x2=302, y2=0) {
  const students = colors.map((color,i)=>({id:String(i), name:String(i), color}));
  const route = {line:{x1:0,y1:0,x2,y2},label:{width:216,height:98}};
  const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.innerHTML = renderToStaticMarkup(<ConnectionStroke route={route} students={students} selected={false}/>);
  return svg;
}

it("keeps a single contributor's original solid stroke",()=>{
  const svg=stroke(["#345678"]);
  expect(svg.querySelector("line")?.getAttribute("stroke")).toBe("#345678");
  expect(svg.querySelector("circle")).toBeNull();
});

it.each([[302,0],[0,212],[350,270],[-350,270]])("cycles the selected colors on both sides of a %i by %i line",(x,y)=>{
  for (const colors of [["red","blue"],["red","blue","green"],["green","red"]]) {
    const dots=[...stroke(colors,x,y).querySelectorAll("circle")];
    expect(dots.length).toBeGreaterThanOrEqual(6);
    const distances=dots.map((dot,i)=>{
      const cx=Number(dot.getAttribute("cx")), cy=Number(dot.getAttribute("cy"));
      expect(dot.getAttribute("fill")).toBe(colors[i%colors.length]);
      expect(dot.getAttribute("r")).toBe("3");
      expect(cx*y-cy*x).toBeCloseTo(0);
      expect(Math.abs(cx-x/2)>108 || Math.abs(cy-y/2)>49).toBe(true);
      return Math.hypot(cx,cy);
    });
    const half=dots.length/2;
    expect(distances[half-1]).toBeLessThan(Math.hypot(x,y)/2);
    expect(distances[half]).toBeGreaterThan(Math.hypot(x,y)/2);
    for (let i=1;i<dots.length;i++) if (i!==half) expect(distances[i]-distances[i-1]).toBeCloseTo(11);
  }
});
