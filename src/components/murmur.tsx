import Image from "next/image";
import cheer from "@/assets/murmur/cheer.webp";
import point from "@/assets/murmur/point.webp";
import sleep from "@/assets/murmur/sleep.webp";
import think from "@/assets/murmur/think.webp";
import wave from "@/assets/murmur/wave.webp";

/**
 * Murmur, the Playmur cow (docs/demo-day/murmur.js), as small pre-rendered pictures so the app never loads three.js.
 * Only for waiting, done and empty states, never next to recordings or answers. Safe to import from client components.
 * Decorative by default (alt=""); the text beside it says what is going on.
 */
const POSES = { cheer, point, sleep, think, wave } as const;
export type MurmurPose = keyof typeof POSES;

export function Murmur({ pose, className = "", bob = false, alt = "" }: { pose: MurmurPose; className?: string; bob?: boolean; alt?: string }) {
  return <Image src={POSES[pose]} alt={alt} unoptimized draggable={false} className={`h-auto select-none ${bob ? "murmur-bob" : ""} ${className}`} />;
}
