import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { supabase } from "../lib/supabase"
import { Input } from "../components/ui/input"
import { Button } from "../components/ui/button"
import { Card, CardContent } from "../components/ui/card"
import { ArrowLeft, Search, User, Phone, CreditCard, Calendar as CalendarIcon, Cake, Wallet, Clock, Pencil, X } from "lucide-react"

export default function Customers() {
  const navigate = useNavigate()
  const [customers, setCustomers] = useState<any[]>([])
  const [search, setSearch] = useState("")
  const [loading, setLoading] = useState(true)

  // Estados para o Modal de Edição
  const [editingCustomer, setEditingCustomer] = useState<any>(null)
  const [editFormData, setEditFormData] = useState({ name: '', phone: '', cpf: '', birth_date: '' })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetchCustomers()
  }, [])

  async function fetchCustomers() {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data: userData } = await supabase.from('users').select('store_id').eq('id', user.id).single()
    const storeId = userData?.store_id
    
    // 1. Busca os clientes
    const { data: customersData } = await supabase
      .from('customers')
      .select('*')
      .eq('store_id', storeId)
      .order('name')

    // 2. Busca o histórico de caixa (ledger) para calcular o saldo de todos
    const { data: ledgerData } = await supabase
      .from('ledger')
      .select('customer_id, amount, created_at, transaction_type')
      .eq('store_id', storeId)

    // 3. Busca a regra da loja para saber os dias de validade
    const { data: ruleData } = await supabase
      .from('cashback_rules')
      .select('expiration_days')
      .eq('store_id', storeId)
      .single()

    const expirationDays = ruleData?.expiration_days || 30

    // 4. Junta tudo e calcula o saldo e a validade para cada cliente
    const enrichedCustomers = (customersData || []).map(customer => {
      const customerLedger = ledgerData?.filter(l => l.customer_id === customer.id) || []
      
      // Calcula o saldo somando as transações
      const balance = customerLedger.reduce((acc, curr) => acc + Number(curr.amount), 0)

      // Calcula a validade baseada na última vez que ele ganhou cashback
      const earnedTransactions = customerLedger.filter(l => l.transaction_type === 'EARNED')
      let expirationDate = null
      let isExpired = false

      if (earnedTransactions.length > 0 && balance > 0) {
        // Pega a transação mais recente
        const latestEarned = earnedTransactions.reduce((latest, current) => {
          return new Date(current.created_at) > new Date(latest.created_at) ? current : latest
        })

        // Adiciona os dias de validade à data da última transação
        const lastDate = new Date(latestEarned.created_at)
        lastDate.setDate(lastDate.getDate() + expirationDays)
        expirationDate = lastDate

        // Verifica se hoje já passou da data de expiração
        isExpired = new Date() > expirationDate
      }

      return {
        ...customer,
        balance: balance > 0 ? balance : 0, // Evita exibir saldos negativos se houver inconsistência
        expirationDate,
        isExpired
      }
    })
    
    setCustomers(enrichedCustomers)
    setLoading(false)
  }

  // Funções do Modal de Edição
  const openEditModal = (customer: any) => {
    setEditingCustomer(customer)
    setEditFormData({
      name: customer.name || '',
      phone: customer.phone || '',
      cpf: customer.cpf || '',
      birth_date: customer.birth_date || ''
    })
  }

  const handleSaveEdit = async () => {
    if (!editingCustomer) return
    setSaving(true)

    const { error } = await supabase
      .from('customers')
      .update({
        name: editFormData.name,
        phone: editFormData.phone,
        cpf: editFormData.cpf,
        birth_date: editFormData.birth_date
      })
      .eq('id', editingCustomer.id)

    setSaving(false)

    if (error) {
      alert("Erro ao atualizar cliente. Verifique se o CPF ou Telefone já existem.")
      console.error(error)
    } else {
      setEditingCustomer(null)
      fetchCustomers() // Recarrega a lista para mostrar os dados novos
    }
  }

  const filteredCustomers = customers.filter(c => 
    c.name.toLowerCase().includes(search.toLowerCase()) || c.cpf.includes(search)
  )

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)
  }

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "N/I"
    const [year, month, day] = dateStr.split('-')
    return `${day}/${month}/${year}`
  }

  const formatExpirationDate = (date: Date) => {
    return new Intl.DateTimeFormat('pt-BR').format(date)
  }

  const isBirthdayMonth = (dateStr: string) => {
    if (!dateStr) return false
    const birthMonth = parseInt(dateStr.split('-')[1], 10)
    const currentMonth = new Date().getMonth() + 1
    return birthMonth === currentMonth
  }

  return (
    <div className="min-h-screen bg-zinc-50 p-6 md:p-10 font-sans">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="flex flex-col md:flex-row md:justify-between md:items-center gap-4">
          <div className="flex items-center gap-4">
            <Button variant="ghost" onClick={() => navigate('/dashboard')}><ArrowLeft size={20} /></Button>
            <h1 className="text-2xl font-bold text-zinc-900">Meus Clientes</h1>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={18} />
            <Input 
              placeholder="Buscar nome ou CPF..." 
              className="pl-10 h-12 bg-white" 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </header>

        <Card className="border-zinc-200 shadow-sm overflow-hidden">
          <CardContent className="p-0">
            {loading ? (
              <div className="p-10 text-center text-zinc-500">Calculando saldos e validades...</div>
            ) : filteredCustomers.length === 0 ? (
              <div className="p-10 text-center text-zinc-500">Nenhum cliente encontrado.</div>
            ) : (
              <div className="divide-y divide-zinc-100">
                {filteredCustomers.map(customer => (
                  <div key={customer.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between hover:bg-zinc-50 transition-colors gap-4">
                    
                    {/* INFORMAÇÕES DO CLIENTE */}
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-emerald-100 rounded-full flex shrink-0 items-center justify-center text-emerald-600">
                        <User size={24} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-bold text-zinc-900 text-lg">{customer.name}</p>
                          {isBirthdayMonth(customer.birth_date) && (
                            <span className="flex items-center gap-1 bg-pink-100 text-pink-700 text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
                              <Cake size={10} /> Mês do Aniversário
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500 mt-1">
                          <span className="flex items-center gap-1"><CreditCard size={12} /> {customer.cpf}</span>
                          <span className="flex items-center gap-1"><Phone size={12} /> {customer.phone}</span>
                          <span className="flex items-center gap-1"><CalendarIcon size={12} /> Nasc: {formatDate(customer.birth_date)}</span>
                        </div>
                      </div>
                    </div>

                    {/* DADOS DE CASHBACK E BOTÕES */}
                    <div className="flex items-center justify-between sm:justify-end gap-6 sm:w-auto w-full border-t sm:border-0 pt-4 sm:pt-0 border-zinc-100">
                      
                      {/* BLOCO DE SALDO E VALIDADE */}
                      <div className="text-left sm:text-right">
                        <div className="flex items-center gap-1 sm:justify-end text-zinc-400 mb-0.5">
                          <Wallet size={12} /> 
                          <span className="text-[10px] uppercase font-bold tracking-wider">Saldo Atual</span>
                        </div>
                        <p className={`text-xl font-black ${customer.balance > 0 ? 'text-emerald-600' : 'text-zinc-400'}`}>
                          {formatCurrency(customer.balance)}
                        </p>
                        
                        {/* AVISO DE VALIDADE (Só aparece se tiver saldo) */}
                        {customer.balance > 0 && customer.expirationDate && (
                          <p className={`text-[11px] flex items-center sm:justify-end gap-1 mt-0.5 font-medium ${customer.isExpired ? 'text-red-500' : 'text-amber-600'}`}>
                            <Clock size={10} /> 
                            {customer.isExpired ? 'Saldo Expirado' : `Vence: ${formatExpirationDate(customer.expirationDate)}`}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {/* BOTAO DE EDITAR */}
                        <Button 
                          variant="outline" 
                          className="h-10 w-10 p-0 text-zinc-500 hover:text-zinc-900" 
                          onClick={() => openEditModal(customer)}
                          title="Editar Cliente"
                        >
                          <Pencil size={18} />
                        </Button>

                        {/* BOTAO ATENDER COM URL PARAMETER */}
                        <Button 
                          className="bg-zinc-900 text-white hover:bg-zinc-800" 
                          onClick={() => navigate(`/pdv?customerId=${customer.id}`)}
                        >
                          Atender
                        </Button>
                      </div>
                    </div>

                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* MODAL DE EDIÇÃO */}
      {editingCustomer && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-md bg-white shadow-xl animate-in fade-in zoom-in-95 duration-200">
            <header className="flex items-center justify-between p-5 border-b border-zinc-100">
              <h2 className="text-lg font-bold text-zinc-900">Editar Cliente</h2>
              <button onClick={() => setEditingCustomer(null)} className="text-zinc-400 hover:text-zinc-700 transition-colors">
                <X size={20} />
              </button>
            </header>
            
            <CardContent className="p-5 space-y-4">
              <div className="space-y-1">
                <label className="text-sm font-medium text-zinc-700">Nome Completo</label>
                <Input 
                  value={editFormData.name} 
                  onChange={e => setEditFormData({...editFormData, name: e.target.value})}
                  placeholder="Nome do cliente"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-sm font-medium text-zinc-700">Telefone / WhatsApp</label>
                  <Input 
                    value={editFormData.phone} 
                    onChange={e => setEditFormData({...editFormData, phone: e.target.value})}
                    placeholder="5511999999999"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium text-zinc-700">CPF</label>
                  <Input 
                    value={editFormData.cpf} 
                    onChange={e => setEditFormData({...editFormData, cpf: e.target.value})}
                    placeholder="000.000.000-00"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-zinc-700">Data de Nascimento</label>
                <Input 
                  type="date"
                  value={editFormData.birth_date} 
                  onChange={e => setEditFormData({...editFormData, birth_date: e.target.value})}
                />
              </div>

              <div className="pt-4 flex gap-3">
                <Button 
                  variant="outline" 
                  className="w-full" 
                  onClick={() => setEditingCustomer(null)}
                  disabled={saving}
                >
                  Cancelar
                </Button>
                <Button 
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white" 
                  onClick={handleSaveEdit}
                  disabled={saving}
                >
                  {saving ? 'Salvando...' : 'Salvar Alterações'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}