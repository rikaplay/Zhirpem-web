import type { Metadata } from "next";
import { postMeta } from "@/lib/serverMeta";
import { PostRedirect } from "./PostRedirect";

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> { return postMeta(params.id); }
export default function Page({ params }: { params: { id: string } }) { return <PostRedirect id={params.id} />; }
