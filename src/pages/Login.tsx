import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { Button } from "../components/ui/button"
import { Input } from "../components/ui/input"
import { Label } from "../components/ui/label"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "../components/ui/card"
import { supabase } from "../lib/supabase"

export default function Login() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const navigate = useNavigate() // Hook de navegação!

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) {
      setError("E-mail ou senha incorretos.")
      setLoading(false)
    } else {
      // Magia acontecendo: em vez de alert, mandamos para o PDV!
      navigate("/pdv")
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-50 p-4">
      <Card className="w-full max-w-md shadow-lg border-zinc-100">
        <CardHeader className="flex flex-col items-center text-center space-y-3 pb-6">
          <img src="/logo.png" alt="Retornou Cashback" className="h-16 w-auto object-contain mb-2" />
          <CardTitle className="text-2xl font-bold text-zinc-900">Acesso ao Sistema</CardTitle>
          <CardDescription className="text-zinc-500">
            Digite suas credenciais para acessar o painel da sua loja.
          </CardDescription>
        </CardHeader>
        
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <Input 
                id="email" type="email" placeholder="vendedor@loja.com.br" 
                value={email} onChange={(e) => setEmail(e.target.value)} required
                className="focus-visible:ring-emerald-500"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Senha</Label>
              <Input 
                id="password" type="password" value={password}
                onChange={(e) => setPassword(e.target.value)} required
                className="focus-visible:ring-emerald-500"
              />
            </div>
            {error && <p className="text-sm text-red-500 font-medium">{error}</p>}
            <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white" disabled={loading}>
              {loading ? "Entrando..." : "Entrar"}
            </Button>
          </form>
        </CardContent>
        
        <CardFooter className="flex justify-center border-t border-zinc-100 pt-6 mt-2">
          <p className="text-xs text-zinc-400">&copy; {new Date().getFullYear()} Retornou - Tecnologia em Cashback</p>
        </CardFooter>
      </Card>
    </div>
  )
}