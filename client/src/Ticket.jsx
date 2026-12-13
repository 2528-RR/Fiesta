import { Canvas, useFrame } from "@react-three/fiber";
import { Float } from "@react-three/drei";
import { useRef, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";
function Pass({ back }) {
  const ref = useRef();
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 1000;
    c.height = 510;
    const g = c.getContext("2d");
    g.fillStyle = back ? "#b39bff" : "#dcff55";
    g.beginPath();
    g.roundRect(0, 0, 1000, 510, 36);
    g.fill();
    g.fillStyle = "#191820";
    g.font = "bold 34px Arial";
    g.fillText("✳  FIESTA     /     CAMPUS PASS", 45, 72);
    g.font = "bold 168px Arial";
    g.fillText("Admit", 35, 245);
    g.fillText("One.", 35, 386);
    g.font = "bold 28px monospace";
    g.fillText("ALL CLUBS    •    ALL EVENTS", 46, 468);
    g.save();
    g.translate(620, 260);
    g.fillStyle = "#ff6847";
    for (let i = 0; i < 15; i++) {
      g.rotate(Math.PI / 15);
      g.fillRect(-16, -126, 32, 252);
    }
    g.restore();
    g.setLineDash([12, 10]);
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(790, 0);
    g.lineTo(790, 510);
    g.stroke();
    for (let i = 0; i < 395; i += 7) g.fillRect(835, 45 + i, 120, 1 + (i % 5));
    g.fillText("F–001", 850, 473);
    g.globalCompositeOperation = "destination-out";
    for (let y of [0, 510]) {
      g.beginPath();
      g.arc(790, y, 26, 0, 7);
      g.fill();
    }
    const map = new CanvasTexture(c);
    map.colorSpace = SRGBColorSpace;
    return map;
  }, [back]);
  useFrame(({ pointer }) => {
    ref.current.rotation.y = 0.13 + pointer.x * 0.19;
    ref.current.rotation.x = pointer.y * 0.15 + window.scrollY * 0.0005;
  });
  return (
    <mesh
      ref={ref}
      position={back ? [0, 0.28, -0.5] : [0, -0.18, 0.2]}
      rotation={[0, 0, back ? -0.17 : 0.15]}
    >
      <planeGeometry args={[4.6, 2.35]} />
      <meshBasicMaterial map={tex} transparent />
    </mesh>
  );
}
export default function Ticket({ visible }) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={visible ? "always" : "never"}
      camera={{ position: [0, 0, 5], fov: 44 }}
    >
      <Float speed={1.6} rotationIntensity={0.35} floatIntensity={0.5}>
        <Pass back />
        <Pass />
      </Float>
    </Canvas>
  );
}
