import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getUser()) redirect("/");
  return (
    <main className="relative grid min-h-dvh lg:grid-cols-[1.2fr_1fr]">
      <section className="relative flex flex-col justify-between border-b border-rule-strong px-6 py-10 sm:px-12 lg:border-b-0 lg:border-r lg:py-14">
        <div className="flex items-center gap-5">
          <span className="font-sans text-[1.65rem] font-extrabold tracking-[0.32em] [font-stretch:90%]">CLAIMRUNNER</span>
          <span className="label leading-tight">Risk operations<br />console</span>
        </div>
        <div className="my-14 lg:my-0">
          <h1 className="display text-[clamp(3rem,7.5vw,6rem)]">You sign.<br />We chase.</h1>
          <p className="mt-6 max-w-[46ch] font-serif text-[1.2rem] leading-relaxed text-ink-2">
            ClaimRunner finds the losses, assembles the evidence and negotiates the payout. The risk manager keeps every
            signature. This console is for authorized staff of the risk team, finance and IT.
          </p>
        </div>
        <p className="label text-ink-3">Internal system · Access is logged · Synthetic data</p>
      </section>
      <section className="flex items-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-sm">
          <h2 className="font-sans text-2xl font-bold">Sign in</h2>
          <p className="mt-2 font-serif text-ink-2">Use the work account your administrator created for you.</p>
          <LoginForm next={next} />
        </div>
      </section>
    </main>
  );
}
