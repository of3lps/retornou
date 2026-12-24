import { useEffect, useState } from "react"
import { useNavigate, Link } from "react-router-dom"
import { supabase } from "../lib/supabase"
import { Button } from "../components/ui/button"
import { Input } from "../components/ui/input"
import { Label } from "../components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card"

// Define uma nova senha para quem já está logado ou chegou pelo link de recuperação
export default function ResetPassword() {
  const navigate = useNavigate()
  const [hasSession, setHasSession] = useState<boolean | null>(null)
  const [password, setPassword] = useState("")
  const [confirmation, setConfirmation] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setHasSession(!!data.session))
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    if (password !== confirmation) {
      setError("As senhas não são iguais.")
      return
    }
    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password })
    setLoading(false)
    if (error) {
      setError(error.code === "same_password"
        ? "A nova senha precisa ser diferente da atual."
        : "Não foi possível alterar a senha. Entre novamente e tente outra vez.")
      return
    }
    navigate("/dashboard")
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-50 p-4">
      <Card className="w-full max-w-md shadow-lg border-zinc-100">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold text-zinc-900">Nova senha</CardTitle>
          <CardDescription>
            {hasSession === false
              ? "O link expirou ou você não está logado."
              : "Escolha a senha que você vai usar para entrar."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {hasSession === false && (
            <Link to="/login" className="block text-center font-bold text-emerald-600 hover:underline">Ir para o login</Link>
          )}
          {hasSession && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="password">Nova senha</Label>
                <Input id="password" type="password" autoComplete="new-password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmation">Repita a nova senha</Label>
                <Input id="confirmation" type="password" autoComplete="new-password" minLength={6} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} required />
              </div>
              {error && <p className="text-sm text-red-500 font-medium">{error}</p>}
              <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white" disabled={loading}>
                {loading ? "Salvando..." : "Salvar nova senha"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
