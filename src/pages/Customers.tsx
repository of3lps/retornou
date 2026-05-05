import { useEffect, useState } from "react"
import { useNavigate, Link } from "react-router-dom"
import { supabase } from "../lib/supabase"
import { Input } from "../components/ui/input"
import { Button } from "../components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card"
import { ArrowLeft, Search, User, Phone, CreditCard } from "lucide-react"

export default function Customers() {
  const navigate = useNavigate()
  const [customers, setCustomers] = useState<any[]>([])
  const [search, setSearch] = useState("")
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchCustomers()
  }, [])

  async function fetchCustomers() {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data: userData } = await supabase.from('users').select('store_id').eq('id', user.id).single()
    
    const { data } = await supabase
      .from('customers')
      .select('*')
      .eq('store_id', userData?.store_id)
      .order('name')
    
    setCustomers(data || [])
    setLoading(false)
  }

  const filteredCustomers = customers.filter(c => 
    c.name.toLowerCase().includes(search.toLowerCase()) || c.cpf.includes(search)
  )

  return (
    <div className="min-h-screen bg-zinc-50 p-6 md:p-10 font-sans">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="flex justify-between items-center">
          <div className="flex items-center gap-4">
            <Button variant="ghost" onClick={() => navigate('/dashboard')}><ArrowLeft size={20} /></Button>
            <h1 className="text-2xl font-bold text-zinc-900">Meus Clientes</h1>
          </div>
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={18} />
            <Input 
              placeholder="Buscar nome ou CPF..." 
              className="pl-10" 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </header>

        <Card className="border-zinc-200 shadow-sm">
          <CardContent className="p-0">
            {loading ? (
              <div className="p-10 text-center text-zinc-500">Carregando clientes...</div>
            ) : filteredCustomers.length === 0 ? (
              <div className="p-10 text-center text-zinc-500">Nenhum cliente encontrado.</div>
            ) : (
              <div className="divide-y divide-zinc-100">
                {filteredCustomers.map(customer => (
                  <div key={customer.id} className="p-4 flex items-center justify-between hover:bg-zinc-50 transition-colors">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-zinc-100 rounded-full flex items-center justify-center text-zinc-500">
                        <User size={20} />
                      </div>
                      <div>
                        <p className="font-bold text-zinc-800">{customer.name}</p>
                        <div className="flex gap-4 text-xs text-zinc-500 mt-1">
                          <span className="flex items-center gap-1"><CreditCard size={12} /> {customer.cpf}</span>
                          <span className="flex items-center gap-1"><Phone size={12} /> {customer.phone}</span>
                        </div>
                      </div>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => navigate(`/pdv`)}>Ver no PDV</Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}