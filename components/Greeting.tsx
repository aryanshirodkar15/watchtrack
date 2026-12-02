"use client";

import { useEffect, useState } from "react";

// "Good evening" needs the viewer's clock, not the server's, so it is
// worked out after mount; the first paint says "Welcome back" instead.
export default function Greeting({ name }: { name: string }) {
  const [hello, setHello] = useState("Welcome back");
  useEffect(() => {
    const h = new Date().getHours();
    setHello(h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening");
  }, []);
  const first = name.split(/\s+/)[0];
  return (
    <>
      {hello}
      {first ? `, ${first}` : ""}
    </>
  );
}
