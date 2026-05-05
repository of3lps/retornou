import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { supabase } from "../lib/supabase"
import { Button } from "../components/ui/button"
import { Input } from "../components/ui/input"
import { Label } from "../components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card"
import { ArrowLeft, Save, Percent, CheckCircle2 } from "lucide-react"

export default function Settings() {
  const navigate = useNavigate()
  const [percent, setPercent] = useState("")
  const [ruleId, setRuleId] = useState("")
  const [loading, setLoading] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    async function loadConfig() {
      const { data: { user } } = await supabase.auth.getUser()
      const { data: userData } = await supabase.from('users').select('store_id').eq('id', user?.id).single()
      const { data: rule } = await supabase.from('cashback_rules').select('*').eq('store_id', userData?.store_id).single()
      
      if (rule) {
        setPercent(rule.percentage.toString())
        setRuleId(rule.id)
      }
    }
    loadConfig()
  }, [])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    const { error } = await supabase
      .from('cashback_rules')
      .update({ percentage: Number(percent) })
      .eq('id', ruleId)

    setLoading(false)
    if (!error) {
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50 p-6 md:p-10 font-sans">
      <div className="max-w-2xl mx-auto space-y-6">
        <header className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => navigate('/dashboard')}><ArrowLeft size={20} /></Button>
          <h1 className="text-2xl font-bold text-zinc-900">Configurações da Loja</h1>
        </header>

        <Card className="border-zinc-200 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Percent className="text-emerald-600" /> Regra de Cashback</CardTitle>
            <CardDescription>Defina qual a porcentagem de cada venda que retornará para o cliente.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="percent">Porcentagem padrão (%)</Label>
                <div className="relative">
                  <Input 
                    id="percent" type="number" step="0.1" 
                    value={percent} onChange={(e) => setPercent(e.target.value)}
                    className="text-2xl font-bold h-16 pl-4"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-zinc-400">%</span>
                </div>
              </div>

              <Button type="submit" className="w-full h-14 text-lg bg-zinc-900" disabled={loading}>
                {loading ? "Salvando..." : (
                  <span className="flex items-center gap-2">
                    {saved ? <CheckCircle2 className="text-emerald-400" /> : <Save size={20} />}
                    {saved ? "Configuração Salva!" : "Salvar Alterações"}
                  </span>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}