import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-20">
      <p className="mb-8 text-sm font-semibold tracking-widest text-emerald-700">KANECT</p>
      <h1 className="max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">Your apps. One connection.</h1>
      <p className="mt-6 max-w-xl text-lg text-muted-foreground">Connect the apps you use and access them through your AI assistant.</p>
      <div className="mt-10 rounded-xl border bg-card p-6">
        <p className="font-medium">We’re getting things ready.</p>
        <p className="mt-2 text-sm text-muted-foreground">Google sign-in and connections for Gmail, Drive, and Calendar are coming next.</p>
        <Button className="mt-5" disabled>Sign in with Google · Coming soon</Button>
      </div>
    </main>
  );
}
