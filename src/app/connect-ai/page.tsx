import { Suspense } from "react";
import { connection } from "next/server";
import { issuer } from "@/lib/oauth/store";
import { SetupWizard } from "./setup-wizard";
async function Setup(){await connection();return <SetupWizard connectionUrl={`${issuer()}/api/mcp`}/>;}
export default function ConnectAI(){return <Suspense fallback={<main className="mx-auto max-w-5xl px-6 py-16"><p>Getting your AI setup ready...</p></main>}><Setup/></Suspense>;}
