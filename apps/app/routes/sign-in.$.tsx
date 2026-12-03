import { SignIn } from "@clerk/react";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/sign-in/$")({
  component: SignInPage,
});

function SignInPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <SignIn routing="path" path="/sign-in" />
    </div>
  );
}
