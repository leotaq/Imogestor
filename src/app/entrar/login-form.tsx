"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight } from "lucide-react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type LoginInput, loginSchema } from "@/lib/credentials";
import { login } from "./actions";

export function LoginForm({ invitation }: { invitation?: string }) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: "", password: "" },
  });

  const submit = handleSubmit(async ({ identifier, password }) => {
    const formData = new FormData();
    formData.set("identifier", identifier);
    formData.set("password", password);
    if (invitation) formData.set("convite", invitation);

    const result = await login(formData);
    if (result?.message) setError("root", { message: result.message });
  });

  return (
    <form onSubmit={submit} noValidate className="mt-8 space-y-5">
      <div className="space-y-2">
        <Label htmlFor="identifier">Nome de usuário, e-mail ou telefone</Label>
        <Input id="identifier" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false}
          placeholder="Usuário, e-mail ou telefone com DDD"
          className="h-11 text-base"
          aria-invalid={Boolean(errors.identifier)}
          aria-describedby={errors.identifier ? "identificacao-erro" : undefined}
          {...register("identifier")} />
        {errors.identifier && <p id="identificacao-erro" role="alert" className="text-sm text-destructive">{errors.identifier.message}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Senha</Label>
        <Input id="password" type="password" autoComplete="current-password"
          className="h-11 text-base"
          aria-invalid={Boolean(errors.password)}
          aria-describedby={errors.password ? "senha-erro" : undefined}
          {...register("password")} />
        {errors.password && <p id="senha-erro" role="alert" className="text-sm text-destructive">{errors.password.message}</p>}
      </div>
      {errors.root && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-destructive">{errors.root.message}</p>}
      <Button type="submit" disabled={isSubmitting} className="h-11 w-full justify-between px-4">
        {isSubmitting ? "Entrando…" : "Entrar"}
        <ArrowRight aria-hidden="true" />
      </Button>
    </form>
  );
}
