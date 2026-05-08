import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { supabase } from "../lib/supabase"
import { Button } from "../components/ui/button"
import { Input } from "../components/ui/input"
import { Label } from "../components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card"
import { 
  LogOut, Search, Store, ArrowLeft, 
  Loader2, CheckCircle2, ArrowUpRight, 
  ArrowDownRight, Share2, LayoutDashboard 
} from "lucide-react"

export default function Pdv() {
  const navigate = useNavigate()
  
  // --- ESTADOS DO SISTEMA ---
  const [storeId, setStoreId] = useState<string>("")
  const [storeName, setStoreName] = useState("Carregando loja...")
  const [cashbackPercent, setCashbackPercent] = useState<number>(10)
  const [customMessage, setCustomMessage] = useState("") 
  const [userId, setUserId] = useState<string>("")
  const [isLoading, setIsLoading] = useState(false)
  
  const [step, setStep] = useState<'search' | 'register' | 'action' | 'success'>('search')
  const [actionType, setActionType] = useState<'none' | 'earn' | 'redeem'>('none')
  
  // --- ESTADOS DO CLIENTE ---
  const [customerId, setCustomerId] = useState("")
  const [cpf, setCpf] = useState("")
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [birthDate, setBirthDate] = useState("") // <-- NOVO ESTADO AQUI
  const [balance, setBalance] = useState<number>(0)
  
  // --- ESTADOS DE OPERAÇÃO ---
  const [inputValue, setInputValue] = useState<string>("")
  const [lastTransaction, setLastTransaction] = useState<{type: 'earn' | 'redeem', value: number, total: number} | null>(null)

  useEffect(() => {
    async function loadStoreData() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { navigate("/login"); return }
      setUserId(user.id)
      
      const { data: userData } = await supabase
        .from('users')
        .select('store_id, stores(name)')
        .eq('id', user.id)
        .single()

      if (userData && userData.stores) {
        setStoreId(userData.store_id)
        const storeInfo = Array.isArray(userData.stores) ? userData.stores[0] : userData.stores
        setStoreName(storeInfo.name)

        const { data: ruleData } = await supabase
          .from('cashback_rules')
          .select('percentage, receipt_message')
          .eq('store_id', userData.store_id)
          .single()
        
        if (ruleData) {
          setCashbackPercent(Number(ruleData.percentage))
          setCustomMessage(ruleData.receipt_message || "")
        }
      }
    }
    loadStoreData()
  }, [navigate])

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)
  }

  const handleCpfChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let v = e.target.value.replace(/\D/g, "")
    v = v.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2")
    setCpf(v)
  }

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let v = e.target.value.replace(/\D/g, "")
    v = v.replace(/^(\d{2})(\d)/g, "($1) $2").replace(/(\d{5})(\d)/, "$1-$2")
    setPhone(v)
  }

  const loadCustomerBalance = async (custId: string) => {
    const { data: ledgerData } = await supabase.from('ledger').select('amount').eq('customer_id', custId)
    const total = ledgerData ? ledgerData.reduce((acc, curr) => acc + Number(curr.amount), 0) : 0
    setBalance(total)
  }

  const handleSearchCpf = async (e: React.FormEvent) => {
    e.preventDefault()
    if (cpf.length < 14) return
    setIsLoading(true)
    const { data: customer } = await supabase.from('customers').select('*').eq('store_id', storeId).eq('cpf', cpf).maybeSingle()
    if (customer) {
      setCustomerId(customer.id); setName(customer.name); setPhone(customer.phone || "")
      await loadCustomerBalance(customer.id)
      setStep('action')
    } else { setStep('register') }
    setIsLoading(false)
  }

  const handleRegisterCustomer = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    
    // <-- INSERINDO A DATA NO BANCO
    const { data: newCustomer, error } = await supabase.from('customers').insert({ 
      store_id: storeId, 
      cpf, 
      name, 
      phone,
      birth_date: birthDate || null 
    }).select().single()
    
    if (!error && newCustomer) {
      setCustomerId(newCustomer.id); setBalance(0); setStep('action')
    } else { alert("Erro: " + error?.message) }
    setIsLoading(false)
  }

  const handleTransaction = async (e: React.FormEvent) => {
    e.preventDefault()
    const amountNum = Number(inputValue)
    if (amountNum <= 0) return
    setIsLoading(true)

    let success = false
    let finalValue = 0

    if (actionType === 'earn') {
      finalValue = amountNum * (cashbackPercent / 100)
      const { error } = await supabase.from('ledger').insert({
        store_id: storeId, customer_id: customerId, user_id: userId,
        amount: finalValue, transaction_type: 'EARNED', purchase_amount: amountNum
      })
      if (!error) success = true
    } else {
      if (amountNum > balance) { alert("Saldo insuficiente."); setIsLoading(false); return }
      finalValue = amountNum
      const { error } = await supabase.from('ledger').insert({
        store_id: storeId, customer_id: customerId, user_id: userId,
        amount: -finalValue, transaction_type: 'REDEEMED'
      })
      if (!error) success = true
    }

    if (success) {
      const newTotal = actionType === 'earn' ? balance + finalValue : balance - finalValue
      setLastTransaction({ type: actionType as 'earn' | 'redeem', value: finalValue, total: newTotal })
      setBalance(newTotal)
      setStep('success')
    }
    setIsLoading(false)
  }

  const handleSendWhatsApp = () => {
    if (!lastTransaction) return
    const cleanPhone = phone.replace(/\D/g, "")
    
    let msg = customMessage || "Olá {cliente}! Você ganhou {valor} de cashback na {loja}. Seu saldo é {saldo}."

    msg = msg
      .replace(/\\n/g, '\n') 
      .replace(/{cliente}/g, name.split(' ')[0]) 
      .replace(/{valor}/g, formatCurrency(lastTransaction.value))
      .replace(/{saldo}/g, formatCurrency(lastTransaction.total))
      .replace(/{loja}/g, storeName)

    window.open(`https://wa.me/55${cleanPhone}?text=${encodeURIComponent(msg)}`, '_blank')
  }

  const handleReset = () => {
    // <-- LIMPANDO A DATA AO RESETAR
    setStep('search'); setActionType('none'); setCpf(""); setName(""); setPhone(""); setBirthDate(""); setInputValue(""); setLastTransaction(null)
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    navigate("/login")
  }

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col font-sans">
      <header className="bg-white border-b border-zinc-200 px-6 py-4 flex justify-between items-center shadow-sm">
        <div className="flex items-center gap-2 text-emerald-700">
          <Store size={22} />
          <h1 className="text-xl font-bold tracking-tight">{storeName}</h1>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" className="text-zinc-600 border-zinc-200" onClick={() => navigate('/dashboard')}>
            <LayoutDashboard size={18} className="mr-2" /> Painel
          </Button>
          <Button variant="ghost" className="text-zinc-500 hover:text-red-600" onClick={handleLogout}>
            <LogOut size={18} className="mr-2" /> Sair
          </Button>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center p-6">
        
        {step === 'search' && (
          <Card className="w-full max-w-lg shadow-md">
            <CardHeader className="text-center pb-4">
              <CardTitle className="text-2xl font-bold text-zinc-800">Identificar Cliente</CardTitle>
              <CardDescription>Digite o CPF para iniciar o atendimento.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSearchCpf} className="flex gap-3">
                <Input type="text" placeholder="000.000.000-00" className="text-lg py-6" value={cpf} onChange={handleCpfChange} maxLength={14} required />
                <Button type="submit" size="lg" className="py-6 px-8 bg-emerald-600 hover:bg-emerald-700" disabled={isLoading}>
                  {isLoading ? <Loader2 className="animate-spin" /> : <Search size={22} />}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {step === 'register' && (
          <Card className="w-full max-w-lg shadow-md">
            <CardHeader className="text-center relative">
              <Button variant="ghost" size="icon" className="absolute left-4 top-4" onClick={handleReset}><ArrowLeft /></Button>
              <CardTitle className="text-2xl font-bold text-zinc-800">Novo Cliente</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleRegisterCustomer} className="space-y-4">
                <div><Label>CPF</Label><Input value={cpf} disabled className="bg-zinc-100" /></div>
                <div><Label>Nome Completo</Label><Input value={name} onChange={(e) => setName(e.target.value)} required autoFocus /></div>
                
                {/* <-- CAMPO DE DATA ADICIONADO AQUI --> */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>WhatsApp</Label>
                    <Input placeholder="(00) 00000-0000" value={phone} onChange={handlePhoneChange} maxLength={15} required />
                  </div>
                  <div>
                    <Label>Nascimento <span className="text-zinc-400 font-normal">(Opcional)</span></Label>
                    <Input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
                  </div>
                </div>

                <Button type="submit" className="w-full bg-emerald-600 py-6 text-lg mt-2" disabled={isLoading}>Cadastrar e Continuar</Button>
              </form>
            </CardContent>
          </Card>
        )}

        {step === 'action' && (
          <Card className="w-full max-w-lg shadow-md">
            <CardHeader className="text-center border-b border-zinc-100 relative">
              <Button variant="ghost" size="icon" className="absolute left-4 top-4" onClick={handleReset}><ArrowLeft /></Button>
              <CardTitle className="text-xl font-bold text-zinc-800">{name}</CardTitle>
              <CardDescription>{cpf}</CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="bg-zinc-900 text-white p-6 rounded-xl text-center mb-6">
                <p className="text-zinc-400 text-xs uppercase mb-1">Saldo Disponível</p>
                <p className="text-4xl font-black">{formatCurrency(balance)}</p>
              </div>

              {actionType === 'none' ? (
                <div className="grid grid-cols-1 gap-3">
                  <Button className="h-20 text-lg bg-emerald-600" onClick={() => setActionType('earn')}>
                    <ArrowUpRight className="mr-2" /> Lançar Compra (+{cashbackPercent}%)
                  </Button>
                  <Button variant="outline" className="h-20 text-lg border-amber-500 text-amber-700" onClick={() => setActionType('redeem')} disabled={balance <= 0}>
                    <ArrowDownRight className="mr-2" /> Resgatar Saldo
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleTransaction} className="space-y-4">
                  <div>
                    <Label className="text-lg">{actionType === 'earn' ? "Valor da Compra" : "Valor do Resgate"}</Label>
                    <Input type="number" step="0.01" className="text-3xl h-16 font-bold" value={inputValue} onChange={(e) => setInputValue(e.target.value)} required autoFocus />
                    
                    {actionType === 'earn' && inputValue && (
                      <p className="text-emerald-600 mt-2 font-medium">
                        Ganho previsto: {formatCurrency(Number(inputValue) * (cashbackPercent/100))}
                      </p>
                    )}
                  </div>

                  <div className="flex gap-2 pt-2">
                    <Button type="button" variant="ghost" className="flex-1 py-6" onClick={() => {setActionType('none'); setInputValue("")}}>Voltar</Button>
                    <Button type="submit" className="flex-[2] py-6 text-lg bg-zinc-900 text-white" disabled={isLoading}>Confirmar</Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        )}

        {step === 'success' && (
          <Card className="w-full max-w-lg shadow-xl border-emerald-100">
            <CardContent className="pt-10 pb-8 text-center space-y-6">
              <CheckCircle2 size={60} className="text-emerald-500 mx-auto" />
              <h2 className="text-3xl font-black text-zinc-900">Sucesso!</h2>
              <div className="bg-zinc-50 rounded-lg p-4 flex justify-between items-center border border-zinc-100">
                <span className="text-zinc-500">Valor da Operação:</span>
                <span className="text-xl font-bold">{formatCurrency(lastTransaction?.value || 0)}</span>
              </div>
              <Button className="w-full bg-[#25D366] hover:bg-[#128C7E] text-white py-7 text-lg shadow-lg" onClick={handleSendWhatsApp}>
                <Share2 className="mr-2" /> Enviar Mensagem (WhatsApp)
              </Button>
              <Button variant="ghost" className="w-full text-zinc-500" onClick={handleReset}>Atender Próximo</Button>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  )
}