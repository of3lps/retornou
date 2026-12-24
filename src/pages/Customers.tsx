import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { supabase } from "../lib/supabase"
import { formatCpf, formatPhone } from "../lib/format"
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

    // Saldo e validade já vêm calculados pelo banco
    const { data, error } = await supabase.rpc('list_customers')
    if (error) {
      alert("Não foi possível carregar os clientes. Tente novamente.")
    } else {
      setCustomers(data)
    }
    setLoading(false)
  }

  // Funções do Modal de Edição
  const openEditModal = (customer: any) => {
    setEditingCustomer(customer)
    setEditFormData({
      name: customer.name || '',
      phone: formatPhone(customer.phone || ''),
      cpf: formatCpf(customer.cpf || ''),
      birth_date: customer.birth_date || ''
    })
  }

  const handleSaveEdit = async () => {
    if (!editingCustomer) return
    const name = editFormData.name.trim()
    const phoneLength = editFormData.phone.replace(/\D/g, "").length
    if (!name) { alert("Informe o nome do cliente."); return }
    if (editFormData.cpf.length !== 14) { alert("Informe o CPF completo, com 11 números."); return }
    if (phoneLength > 0 && phoneLength < 10) { alert("Informe o telefone completo, com DDD."); return }
    setSaving(true)

    const { error } = await supabase
      .from('customers')
      .update({
        name,
        phone: editFormData.phone,
        cpf: editFormData.cpf,
        birth_date: editFormData.birth_date || null
      })
      .eq('id', editingCustomer.id)

    setSaving(false)

    if (error) {
      // 23505: a loja já tem outro cliente com este CPF
      alert(error.code === '23505'
        ? "Já existe outro cliente com este CPF."
        : "Não foi possível salvar as alterações. Tente novamente.")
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
                        
                        {/* PRÓXIMO VENCIMENTO */}
                        {customer.next_expires_at && (
                          <p className="text-[11px] flex items-center sm:justify-end gap-1 mt-0.5 font-medium text-amber-600">
                            <Clock size={10} /> 
                            {formatCurrency(customer.next_expiring_amount)} vence em {formatExpirationDate(new Date(customer.next_expires_at))}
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
                    onChange={e => setEditFormData({...editFormData, phone: formatPhone(e.target.value)})}
                    placeholder="(00) 00000-0000"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium text-zinc-700">CPF</label>
                  <Input 
                    value={editFormData.cpf} 
                    onChange={e => setEditFormData({...editFormData, cpf: formatCpf(e.target.value)})}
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
                  className="flex-1" 
                  onClick={() => setEditingCustomer(null)}
                  disabled={saving}
                >
                  Cancelar
                </Button>
                <Button 
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white" 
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