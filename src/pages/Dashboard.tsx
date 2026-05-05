import { useEffect, useState } from "react"
import { useNavigate, Link } from "react-router-dom"
import { supabase } from "../lib/supabase"
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card"
import { Button } from "../components/ui/button"
import { 
  Users, 
  TrendingUp, 
  ShoppingBag, 
  ArrowDownRight, 
  Store, 
  LogOut, 
  ArrowLeftRight, 
  Wallet, 
  Settings as SettingsIcon,
  Users2
} from "lucide-react"

export default function Dashboard() {
  const navigate = useNavigate()
  const [storeName, setStoreName] = useState("Carregando...")
  const [isLoading, setIsLoading] = useState(true)

  // Métricas de KPI
  const [totalCustomers, setTotalCustomers] = useState(0)
  const [cashbackGenerated, setCashbackGenerated] = useState(0)
  const [cashbackRedeemed, setCashbackRedeemed] = useState(0)
  const [pendingBalance, setPendingBalance] = useState(0)

  // Lista de Transações
  const [recentTx, setRecentTx] = useState<any[]>([])

  useEffect(() => {
    async function loadDashboardData() {
      setIsLoading(true)
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { navigate("/login"); return }

      // 1. Buscar informações da loja vinculada ao usuário
      const { data: userData } = await supabase
        .from('users')
        .select('store_id, stores(name)')
        .eq('id', user.id)
        .single()

      if (!userData || !userData.store_id) return
      
      const storeId = userData.store_id
      const storeInfo = Array.isArray(userData.stores) ? userData.stores[0] : userData.stores
      setStoreName(storeInfo.name)

      // 2. Contar Total de Clientes na loja
      const { count } = await supabase
        .from('customers')
        .select('*', { count: 'exact', head: true })
        .eq('store_id', storeId)
      setTotalCustomers(count || 0)

      // 3. Buscar histórico financeiro (Ledger)
      const { data: ledger } = await supabase
        .from('ledger')
        .select('amount, transaction_type, created_at, customers(name)')
        .eq('store_id', storeId)
        .order('created_at', { ascending: false })

      if (ledger) {
        let generated = 0
        let redeemed = 0
        let pending = 0

        ledger.forEach(tx => {
          const val = Number(tx.amount)
          pending += val // O saldo total pendente é a soma de tudo (ganhos positivos + resgates negativos)
          if (tx.transaction_type === 'EARNED') generated += val
          if (tx.transaction_type === 'REDEEMED') redeemed += Math.abs(val)
        })

        setCashbackGenerated(generated)
        setCashbackRedeemed(redeemed)
        setPendingBalance(pending)
        
        // Exibir apenas as 5 mais recentes na tabela
        setRecentTx(ledger.slice(0, 5))
      }
      setIsLoading(false)
    }

    loadDashboardData()
  }, [navigate])

  const formatCurrency = (val: number) => 
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col font-sans">
      
      {/* HEADER GERENCIAL (Dark Theme) */}
      <header className="bg-zinc-900 border-b border-zinc-800 px-6 py-4 flex justify-between items-center text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="bg-emerald-500 p-2 rounded-lg">
            <TrendingUp size={20} className="text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Painel Retornou</h1>
            <p className="text-xs text-zinc-400">{storeName}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="ghost" className="text-zinc-300 hover:text-white hover:bg-zinc-800" asChild>
            <Link to="/customers">
              <Users2 size={18} className="mr-2" /> Clientes
            </Link>
          </Button>
          
          <Button variant="ghost" className="text-zinc-300 hover:text-white hover:bg-zinc-800" asChild>
            <Link to="/settings">
              <SettingsIcon size={18} className="mr-2" /> Ajustes
            </Link>
          </Button>

          <div className="w-[1px] h-6 bg-zinc-700 mx-2" />

          <Button className="bg-emerald-600 hover:bg-emerald-700 text-white border-none" asChild>
            <Link to="/pdv">
              <Store size={18} className="mr-2" /> Ir para o Caixa
            </Link>
          </Button>

          <Button 
            variant="ghost" 
            className="text-zinc-500 hover:text-red-400" 
            onClick={async () => { await supabase.auth.signOut(); navigate("/login") }}
          >
            <LogOut size={18} />
          </Button>
        </div>
      </header>

      <main className="flex-1 p-6 md:p-10 max-w-7xl mx-auto w-full space-y-8">
        
        {/* LINHA DE INDICADORES (KPIs) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border-zinc-200 shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-zinc-500">Clientes Ativos</CardTitle>
              <Users size={18} className="text-zinc-400" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-black text-zinc-900">{isLoading ? "..." : totalCustomers}</div>
              <p className="text-xs text-emerald-600 font-medium mt-1">Base de dados da loja</p>
            </CardContent>
          </Card>

          <Card className="border-zinc-200 shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-zinc-500">Total Distribuído</CardTitle>
              <ShoppingBag size={18} className="text-emerald-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-black text-zinc-900">{isLoading ? "..." : formatCurrency(cashbackGenerated)}</div>
              <p className="text-xs text-zinc-500 mt-1">Cashback gerado em vendas</p>
            </CardContent>
          </Card>

          <Card className="border-zinc-200 shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-zinc-500">Valor Resgatado</CardTitle>
              <ArrowDownRight size={18} className="text-amber-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-black text-zinc-900">{isLoading ? "..." : formatCurrency(cashbackRedeemed)}</div>
              <p className="text-xs text-zinc-500 mt-1">Créditos usados em novas compras</p>
            </CardContent>
          </Card>

          <Card className="bg-zinc-900 text-white shadow-lg border-none">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-zinc-400">Saldo Circulante</CardTitle>
              <Wallet size={18} className="text-emerald-400" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-black">{isLoading ? "..." : formatCurrency(pendingBalance)}</div>
              <p className="text-xs text-zinc-400 mt-1">Créditos em posse dos clientes</p>
            </CardContent>
          </Card>
        </div>

        {/* ÚLTIMAS MOVIMENTAÇÕES */}
        <Card className="border-zinc-200 shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg font-bold text-zinc-800 flex items-center gap-2">
              <ArrowLeftRight size={20} className="text-zinc-500" /> Histórico Recente
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recentTx.length === 0 ? (
              <div className="text-center py-10">
                <p className="text-zinc-400 italic">Nenhuma movimentação encontrada.</p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-lg border border-zinc-100">
                <table className="w-full text-left text-sm">
                  <thead className="bg-zinc-50 text-zinc-500 uppercase text-[10px] font-bold tracking-widest">
                    <tr>
                      <th className="px-6 py-3">Cliente</th>
                      <th className="px-6 py-3">Data</th>
                      <th className="px-6 py-3">Tipo</th>
                      <th className="px-6 py-3 text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 bg-white">
                    {recentTx.map((tx, i) => {
                      const isEarned = tx.transaction_type === 'EARNED'
                      const customerName = tx.customers?.name || "Cliente"
                      
                      return (
                        <tr key={i} className="hover:bg-zinc-50 transition-colors">
                          <td className="px-6 py-4 font-semibold text-zinc-800">{customerName}</td>
                          <td className="px-6 py-4 text-zinc-500">{new Date(tx.created_at).toLocaleDateString('pt-BR')}</td>
                          <td className="px-6 py-4">
                            <span className={`px-2 py-1 rounded-full text-[10px] font-bold ${isEarned ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                              {isEarned ? 'GANHO' : 'RESGATE'}
                            </span>
                          </td>
                          <td className={`px-6 py-4 text-right font-bold ${isEarned ? 'text-emerald-600' : 'text-amber-600'}`}>
                            {isEarned ? '+' : '-'}{formatCurrency(Math.abs(Number(tx.amount)))}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

      </main>
    </div>
  )
}