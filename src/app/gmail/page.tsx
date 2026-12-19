import type { Metadata } from "next";
import { Mailbox } from "./mailbox";
export const metadata: Metadata = { title: "Gmail · Kanect", description: "Read and search your Gmail, right here in Kanect." };
export default function GmailPage() { return <Mailbox />; }
