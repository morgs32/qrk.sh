import { SignUp } from "@clerk/react";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/sign-up/$")({
  component: SignUpPage,
});

function SignUpPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <SignUp routing="path" path="/sign-up" />
    </div>
  );
}
