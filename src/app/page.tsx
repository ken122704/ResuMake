import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-50 py-12 px-4">
      <div className="container max-w-4xl px-2 sm:px-6 flex flex-col items-center text-center space-y-6 sm:space-y-8">
        {/* Hero Section */}
        <div className="space-y-4">
          {/* Brand Logo with Wordmark */}
          <div className="flex items-center justify-center sm:-mt-10 mb-2 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-full.png"
              alt="ResuMake Logo"
              className="h-32 sm:h-48 md:h-60 w-auto max-w-full object-contain"
            />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl md:text-6xl lg:text-7xl">
            Build Your Professional <br className="hidden sm:inline" />
            <span className="text-blue-600 dark:text-blue-500">Resume in Minutes</span>
          </h1>
          <p className="mx-auto max-w-[700px] text-sm sm:text-base md:text-xl text-slate-500 dark:text-slate-400">
            Create ATS-optimized, Harvard-style resumes with the power of AI. Stand out
            to employers with clean formatting and impactful job descriptions.
          </p>
        </div>

        {/* Call to Action */}
        <div className="w-full sm:w-auto">
          <Link href="/login" className="block sm:inline-block">
            <Button
              size="lg"
              className="w-full sm:w-auto bg-blue-600 text-white hover:bg-blue-700 px-8"
            >
              Get Started
            </Button>
          </Link>
        </div>
      </div>
    </main>
  );
}
