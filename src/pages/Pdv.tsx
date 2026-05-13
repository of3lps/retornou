import { useEffect, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { supabase } from "../lib/supabase"
import { Button } from "../components/ui/button"
import { Input } from "../components/ui/input"
import { Label } from "../components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card"
import { 
  LogOut, Search, Store, ArrowLeft, 
  Loader2, CheckCircle2, ArrowUpRight, 
  ArrowDownRight, Share2, LayoutDashboard,
  Calculator
} from "lucide-react"

export default function Pdv() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  
  // --- ESTADOS DO SISTEMA ---
  const [storeId, setStoreId] = useState<string>("")
  const [storeName, setStoreName] = useState("Carregando loja...")
  const [cashbackPercent, setCashbackPercent] = useState<number>(10)
  const [customMessage, setCustomMessage] = useState("") 
  const [userId, setUserId] = useState<string>("")
  const [isLoading, setIsLoading] = useState(false)
  
  const [step, setStep] = useState<'search' | 'register' | 'action' | 'success'>('search')
  // Adicionado o 'hybrid' para a Compra com Cashback
  const [actionType, setActionType] = useState<'none' | 'earn' | 'redeem' | 'hybrid'>('none')
  
  // --- ESTADOS DO CLIENTE ---
  const [customerId, setCustomerId] = useState("")
  const [cpf, setCpf] = useState("")
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [birthDate, setBirthDate] = useState("")
  const [balance, setBalance] = useState<number>(0)
  
  // --- ESTADOS DE OPERAÇÃO ---
  const [inputValue, setInputValue] = useState<string>("")
  const [redeemValue, setRedeemValue] = useState<string>("") // Novo estado para o valor do cashback utilizado
  
  // Atualizado para suportar os detalhes da transação híbrida
  const [lastTransaction, setLastTransaction] = useState<{
    type: 'earn' | 'redeem' | 'hybrid', 
    value: number, 
    total: number,
    hybridDetails?: { used: number, earned: number, finalPaid: number }
  } | null>(null)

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

        const urlCustomerId = searchParams.get('customerId')
        if (urlCustomerId) {
          setIsLoading(true)
          const { data: customer } = await supabase
            .from('customers')
            .select('*')
            .eq('id', urlCustomerId)
            .eq('store_id', userData.store_id)
            .single()

          if (customer) {
            setCustomerId(customer.id)
            setCpf(customer.cpf)
            setName(customer.name)
            setPhone(customer.phone || "")
            setBirthDate(customer.birth_date || "")
            
            const { data: ledgerData } = await supabase
              .from('ledger')
              .select('amount')
              .eq('customer_id', customer.id)
            
            const total = ledgerData ? ledgerData.reduce((acc, curr) => acc + Number(curr.amount), 0) : 0
            setBalance(total)
            setStep('action')
            navigate('/pdv', { replace: true })
          }
          setIsLoading(false)
        }
      }
    }
    loadStoreData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
      setCustomerId(customer.id); setName(customer.name); setPhone(customer.phone || ""); setBirthDate(customer.birth_date || "")
      await loadCustomerBalance(customer.id)
      setStep('action')
    } else { setStep('register') }
    setIsLoading(false)
  }

  const handleRegisterCustomer = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    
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

    // --- LÓGICA HÍBRIDA (COMPRA COM CASHBACK) ---
    if (actionType === 'hybrid') {
      const usedCashback = Number(redeemValue)
      
      if (usedCashback < 0 || usedCashback > balance) {
        alert("Valor de cashback inválido ou insuficiente.")
        setIsLoading(false)
        return
      }
      if (usedCashback > amountNum) {
        alert("O cashback utilizado não pode ser maior que o valor da compra.")
        setIsLoading(false)
        return
      }

      const finalPaid = amountNum - usedCashback
      const earnedCashback = finalPaid * (cashbackPercent / 100)

      // 1. Inserir a Retirada (Resgate)
      if (usedCashback > 0) {
        await supabase.from('ledger').insert({
          store_id: storeId, customer_id: customerId, user_id: userId,
          amount: -usedCashback, transaction_type: 'REDEEMED'
        })
      }

      // 2. Inserir o Ganho sobre o valor restante
      if (finalPaid > 0) {
        await supabase.from('ledger').insert({
          store_id: storeId, customer_id: customerId, user_id: userId,
          amount: earnedCashback, transaction_type: 'EARNED', purchase_amount: finalPaid
        })
      }

      const newTotal = balance - usedCashback + earnedCashback
      setLastTransaction({ 
        type: 'hybrid', 
        value: earnedCashback, 
        total: newTotal,
        hybridDetails: { used: usedCashback, finalPaid: finalPaid, earned: earnedCashback }
      })
      setBalance(newTotal)
      setStep('success')
      setIsLoading(false)
      return
    }

    // --- LÓGICA TRADICIONAL (SÓ COMPRA OU SÓ RESGATE) ---
    let success = false
    let finalValue = 0

    if (actionType === 'earn') {
      finalValue = amountNum * (cashbackPercent / 100)
      const { error } = await supabase.from('ledger').insert({
        store_id: storeId, customer_id: customerId, user_id: userId,
        amount: finalValue, transaction_type: 'EARNED', purchase_amount: amountNum
      })
      if (!error) success = true
    } else if (actionType === 'redeem') {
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

    // Se for híbrido, informamos o valor novo ganho, para não confundir o cliente
    const valorMsg = lastTransaction.type === 'hybrid' && lastTransaction.hybridDetails 
      ? lastTransaction.hybridDetails.earned 
      : lastTransaction.value

    msg = msg
      .replace(/\\n/g, '\n') 
      .replace(/{cliente}/g, name.split(' ')[0]) 
      .replace(/{valor}/g, formatCurrency(valorMsg))
      .replace(/{saldo}/g, formatCurrency(lastTransaction.total))
      .replace(/{loja}/g, storeName)

    window.open(`https://wa.me/55${cleanPhone}?text=${encodeURIComponent(msg)}`, '_blank')
  }

  const handleReset = () => {
    setStep('search'); setActionType('none'); setCpf(""); setName(""); setPhone(""); setBirthDate(""); setInputValue(""); setRedeemValue(""); setLastTransaction(null)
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
                  <Button className="h-16 text-lg bg-emerald-600" onClick={() => setActionType('earn')}>
                    <ArrowUpRight className="mr-2" /> Lançar Compra Nova
                  </Button>
                  <Button 
                    variant="outline" 
                    className="h-16 text-lg border-emerald-600 text-emerald-700 hover:bg-emerald-50" 
                    onClick={() => { setActionType('hybrid'); setRedeemValue(balance.toString()); }} 
                    disabled={balance <= 0}
                  >
                    <Calculator className="mr-2" /> Compra com Cashback
                  </Button>
                  <Button variant="outline" className="h-16 text-lg border-amber-500 text-amber-700" onClick={() => setActionType('redeem')} disabled={balance <= 0}>
                    <ArrowDownRight className="mr-2" /> Resgatar Saldo (Apenas Retirada)
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleTransaction} className="space-y-4">
                  
                  {/* FORMULÁRIO TRADICIONAL (SÓ EARN OU SÓ REDEEM) */}
                  {actionType !== 'hybrid' && (
                    <div>
                      <Label className="text-lg">{actionType === 'earn' ? "Valor da Compra (R$)" : "Valor do Resgate (R$)"}</Label>
                      <Input type="number" step="0.01" className="text-3xl h-16 font-bold" value={inputValue} onChange={(e) => setInputValue(e.target.value)} required autoFocus />
                      
                      {actionType === 'earn' && inputValue && (
                        <p className="text-emerald-600 mt-2 font-medium">
                          Ganho previsto: {formatCurrency(Number(inputValue) * (cashbackPercent/100))}
                        </p>
                      )}
                    </div>
                  )}

                  {/* FORMULÁRIO HÍBRIDO (COMPRA + CASHBACK) */}
                  {actionType === 'hybrid' && (
                    <div className="space-y-4">
                      <div>
                        <Label className="text-lg">Valor Total da Compra (R$)</Label>
                        <Input type="number" step="0.01" className="text-3xl h-14 font-bold" value={inputValue} onChange={(e) => setInputValue(e.target.value)} required autoFocus />
                      </div>
                      <div>
                        <Label className="text-lg text-amber-600">Cashback a Utilizar (Máx: {formatCurrency(balance)})</Label>
                        <Input type="number" step="0.01" className="text-2xl h-12 font-bold border-amber-300" value={redeemValue} onChange={(e) => setRedeemValue(e.target.value)} max={balance} required />
                      </div>

                      {/* Resumo Dinâmico da Matemática */}
                      {inputValue && (
                        <div className="bg-emerald-50 p-4 rounded-lg mt-2 border border-emerald-100">
                          <div className="flex justify-between text-sm text-zinc-600 mb-1">
                            <span>Valor a pagar pelo cliente:</span>
                            <span className="font-bold text-zinc-900">
                              {formatCurrency(Math.max(0, Number(inputValue) - Number(redeemValue)))}
                            </span>
                          </div>
                          <div className="flex justify-between text-sm text-zinc-600">
                            <span>Novo cashback gerado ({cashbackPercent}%):</span>
                            <span className="font-bold text-emerald-600">
                              {formatCurrency(Math.max(0, Number(inputValue) - Number(redeemValue)) * (cashbackPercent/100))}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex gap-2 pt-2">
                    <Button type="button" variant="ghost" className="flex-1 py-6" onClick={() => {setActionType('none'); setInputValue(""); setRedeemValue("");}}>Voltar</Button>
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
              
              {/* TELA DE SUCESSO HÍBRIDA */}
              {lastTransaction?.type === 'hybrid' && lastTransaction.hybridDetails ? (
                <div className="bg-zinc-50 rounded-lg p-4 space-y-2 border border-zinc-100 text-left">
                  <div className="flex justify-between text-sm text-zinc-600">
                    <span>Cashback utilizado:</span>
                    <span className="text-amber-600 font-bold">- {formatCurrency(lastTransaction.hybridDetails.used)}</span>
                  </div>
                  <div className="flex justify-between text-sm text-zinc-600">
                    <span>Valor pago na loja:</span>
                    <span className="text-zinc-900 font-bold">{formatCurrency(lastTransaction.hybridDetails.finalPaid)}</span>
                  </div>
                  <div className="flex justify-between text-sm border-t border-zinc-200 pt-2 mt-2">
                    <span className="text-zinc-600">Novo Cashback Ganho:</span>
                    <span className="text-emerald-600 font-black">+ {formatCurrency(lastTransaction.hybridDetails.earned)}</span>
                  </div>
                </div>
              ) : (
                /* TELA DE SUCESSO TRADICIONAL */
                <div className="bg-zinc-50 rounded-lg p-4 flex justify-between items-center border border-zinc-100">
                  <span className="text-zinc-500">Valor da Operação:</span>
                  <span className={`text-xl font-bold ${lastTransaction?.type === 'earn' ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {lastTransaction?.type === 'earn' ? '+' : '-'} {formatCurrency(lastTransaction?.value || 0)}
                  </span>
                </div>
              )}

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