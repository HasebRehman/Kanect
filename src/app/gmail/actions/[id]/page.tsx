import { Suspense } from "react";
import { ActionReview } from "./review";
export default function MailActionPage() { return <Suspense fallback={<p>Loading your review...</p>}><ActionReview/></Suspense>; }
