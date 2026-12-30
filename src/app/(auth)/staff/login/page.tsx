import { LoginForm } from "@/components/staff/auth-forms";

export default async function LoginPage({ searchParams }: PageProps<"/staff/login">) {
  const { next } = await searchParams;
  return <LoginForm next={typeof next === "string" ? next : "/staff"} />;
}
