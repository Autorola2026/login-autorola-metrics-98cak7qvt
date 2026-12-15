import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { FileText } from 'lucide-react'

const BRAND_NAVY = '#0A2540'

export default function Relatorios() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base" style={{ color: BRAND_NAVY }}>
            <FileText className="h-4 w-4" aria-hidden="true" />
            Relatórios
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Em breve. A geração de relatórios periódicos com os dados reais do Instagram
            @autorola.brasil está em desenvolvimento.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
