import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { supabase } from "../lib/supabase"
import { Button } from "../components/ui/button"
import { Input } from "../components/ui/input"
import { Label } from "../components/ui/label"
import { Textarea } from "../components/ui/textarea"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card"
import { ArrowLeft, Save, Percent, CheckCircle2, MessageSquare, Clock } from "lucide-react"

export default function Settings() {
  const navigate = useNavigate()
  const [percent, setPercent] = useState("")
  const [expiration, setExpiration] = useState("")
  const [message, setMessage] = useState("")
  const [ruleId, setRuleId] = useState("")
  const [loading, setLoading] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    async function loadConfig() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data: userData } = await supabase.from('users').select('store_id').eq('id', user.id).single()
      const { data: rule } = await supabase.from('cashback_rules').select('*').eq('store_id', userData?.store_id).single()
      
      if (rule) {
        setPercent(rule.percentage.toString())
        setExpiration(rule.expiration_days?.toString() || "30")
        setMessage(rule.receipt_message || "")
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
      .update({ 
        percentage: Number(percent),
        expiration_days: Number(expiration),
        receipt_message: message
      })
      .eq('id', ruleId)
      .select('id')
      .single()

    setLoading(false)
    if (!error) {
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } else {
      alert("Erro ao guardar: " + error.message)
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50 p-6 md:p-10 font-sans">
      <div className="max-w-2xl mx-auto space-y-6">
        <header className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => navigate('/dashboard')}><ArrowLeft size={20} /></Button>
          <h1 className="text-2xl font-bold text-zinc-900">Configurações da Loja</h1>
        </header>

        <form onSubmit={handleSave} className="space-y-6">
          {/* CARD: REGRAS DE NEGÓCIO */}
          <Card className="border-zinc-200 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-zinc-800">
                <Percent className="text-emerald-600" size={20} /> Regras de Cashback
              </CardTitle>
              <CardDescription>Define a percentagem de ganho e quanto tempo o saldo fica disponível.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="percent">Percentagem de Ganho (%)</Label>
                  <Input 
                    id="percent" type="number" step="0.1" min="0" max="100" required
                    value={percent} onChange={(e) => setPercent(e.target.value)}
                    className="text-xl font-bold h-12"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="expiration" className="flex items-center gap-1"><Clock size={14}/> Validade (Dias)</Label>
                  <Input 
                    id="expiration" type="number" min="1" max="3650" step="1" required
                    value={expiration} onChange={(e) => setExpiration(e.target.value)}
                    className="text-xl font-bold h-12"
                  />
                </div>
              </div>
              <p className="text-sm text-zinc-500">Mudanças valem para as próximas compras. O cashback já ganho mantém o vencimento original.</p>
            </CardContent>
          </Card>

          {/* CARD: MENSAGEM PERSONALIZADA */}
          <Card className="border-zinc-200 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-zinc-800">
                <MessageSquare className="text-blue-600" size={20} /> Mensagem de Comprovativo
              </CardTitle>
              <CardDescription>
                Personaliza o texto que o cliente recebe no WhatsApp. 
                Utiliza as tags: <b>{'{cliente}'}</b>, <b>{'{valor}'}</b>, <b>{'{saldo}'}</b> e <b>{'{loja}'}</b>.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Textarea 
                rows={6} 
                value={message} 
                onChange={(e) => setMessage(e.target.value)}
                className="font-mono text-sm leading-relaxed bg-zinc-50"
                placeholder="Escreve a tua mensagem aqui..."
              />
            </CardContent>
          </Card>

          <Button type="submit" className="w-full h-14 text-lg bg-zinc-900 text-white hover:bg-zinc-800 transition-all shadow-lg" disabled={loading}>
            {loading ? "A guardar..." : (
              <span className="flex items-center gap-2">
                {saved ? <CheckCircle2 className="text-emerald-400" /> : <Save size={20} />}
                {saved ? "Configurações Guardadas!" : "Guardar Alterações"}
              </span>
            )}
          </Button>
          <Button type="button" variant="ghost" className="w-full text-zinc-500" onClick={() => navigate('/reset-password')}>
            Alterar minha senha
          </Button>
        </form>
      </div>
    </div>
  )
}