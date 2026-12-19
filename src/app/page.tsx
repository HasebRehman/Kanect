import { BrandMark } from "@/components/brand-mark";
import Link from "next/link";

export default function Home() {
  return <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-20">
    <Link href="/" aria-label="Kanect home" className="mb-8 flex w-fit items-center gap-3 text-2xl font-semibold tracking-tight text-[#294233]"><BrandMark size={46}/>kanect<span className="-ml-3 text-[#78976a]">.</span></Link>
    <h1 className="max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">Your apps. One connection.</h1>
    <p className="mt-6 max-w-xl text-lg text-muted-foreground">Connect the apps you use and access them through your AI assistant.</p>
    <Link href="/login" className="mt-8 w-fit rounded-lg bg-primary px-5 py-3 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-4">Sign in with Google</Link>
  </main>;
}
