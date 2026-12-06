import Image from "next/image";

export function BrandLogo({ size = "md", invert = false }: { size?: "sm" | "md" | "lg"; invert?: boolean }) {
  const w = { sm: 104, md: 132, lg: 190 }[size];
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className={invert ? "rounded-lg bg-white px-2 py-1" : ""}>
        <Image src="/brand/industec-logo.png" alt="Industec" width={w} height={Math.round((w * 83) / 233)} priority />
      </span>
      <span className="leading-none">
        <span className="block text-sm font-extrabold tracking-wide text-leaf-500">+ SEGURA</span>
        <span className={invert ? "block text-[10px] font-bold uppercase tracking-[.2em] text-white/80" : "block text-[10px] font-bold uppercase tracking-[.2em] text-navy-500"}>Academy</span>
      </span>
    </span>
  );
}

export const SLOGAN = "Conhecimento que transforma. Capacitação que protege. Segurança que inspira.";
