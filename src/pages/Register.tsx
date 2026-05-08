import { useState } from "react"
import { useNavigate, Link } from "react-router-dom"
import { supabase } from "../lib/supabase"
import { Button } from "../components/ui/button"
import { Input } from "../components/ui/input"
import { Label } from "../components/ui/label"
import { Card, CardContent } from "../components/ui/card"
import { Loader2, Store, Mail, Lock } from "lucide-react"

export default function Register() {
  const navigate = useNavigate()
  const [storeName, setStoreName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setErrorMsg("")

    try {
      // 1. Cria a conta de Autenticação
      const { data: authData, error: authError } = await supabase.auth.signUp({ 
        email, 
        password 
      })
      if (authError) throw authError
      if (!authData.user) throw new Error("Erro ao criar usuário.")

      // 2. Cria a Loja 
      const { data: storeData, error: storeError } = await supabase
        .from('stores')
        .insert({ name: storeName })
        .select()
        .single()
      if (storeError) throw storeError

      // 3. Vincula o Usuário à Loja (AGORA COM 'ADMIN' MAIÚSCULO)
      const { error: userError } = await supabase
        .from('users')
        .insert({ 
          id: authData.user.id, 
          store_id: storeData.id,
          name: "Administrador",
          role: "ADMIN" 
        })
      if (userError) throw userError

      // 4. Cria a Regra Padrão
      const defaultMessage = "Olá {cliente}! Sua compra na {loja} gerou {valor} de cashback! 🤑\n\nSeu saldo total agora é de {saldo}.\n\nAproveite na sua próxima visita! 🏠"
      const { error: ruleError } = await supabase
        .from('cashback_rules')
        .insert({
          store_id: storeData.id,
          percentage: 10,
          expiration_days: 30,
          receipt_message: defaultMessage
        })
      if (ruleError) throw ruleError

      // Sucesso total
      navigate("/dashboard")

    } catch (error: any) {
      console.error("Erro no registro:", error)
      setErrorMsg(error.message || "Ocorreu um erro ao criar a conta. Tente novamente.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col items-center justify-center p-4 font-sans">
      <div className="w-full max-w-md space-y-8">
        <div className="flex flex-col items-center text-center">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center mb-6 shadow-sm">
            <Store size={32} />
          </div>
          <h1 className="text-3xl font-black text-zinc-900 tracking-tight">Criar sua Loja</h1>
          <p className="text-zinc-500 mt-2">Comece a fidelizar seus clientes em 1 minuto.</p>
        </div>

        <Card className="border-zinc-200 shadow-xl">
          <CardContent className="pt-6">
            <form onSubmit={handleRegister} className="space-y-5">
              
              <div className="space-y-2">
                <Label>Nome do Estabelecimento</Label>
                <div className="relative">
                  <Store className="absolute left-3 top-3 text-zinc-400" size={18} />
                  <Input 
                    placeholder="Ex: Padaria do Centro" className="pl-10 h-12" 
                    value={storeName} onChange={(e) => setStoreName(e.target.value)} required 
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>E-mail (Login)</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 text-zinc-400" size={18} />
                  <Input 
                    type="email" placeholder="seu@email.com" className="pl-10 h-12" 
                    value={email} onChange={(e) => setEmail(e.target.value)} required 
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Senha</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 text-zinc-400" size={18} />
                  <Input 
                    type="password" placeholder="Mínimo 6 caracteres" className="pl-10 h-12" minLength={6}
                    value={password} onChange={(e) => setPassword(e.target.value)} required 
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 bg-red-50 text-red-600 text-sm rounded-md border border-red-100 animate-in fade-in zoom-in duration-200">
                  {errorMsg}
                </div>
              )}

              <Button type="submit" className="w-full h-12 text-lg bg-emerald-600 hover:bg-emerald-700 shadow-md transition-all" disabled={isLoading}>
                {isLoading ? <Loader2 className="animate-spin mx-auto" /> : "Criar Minha Conta"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-sm text-zinc-500">
          Já tem uma conta? <Link to="/login" className="font-bold text-emerald-600 hover:underline">Faça login aqui</Link>
        </p>
      </div>
    </div>
  )
}