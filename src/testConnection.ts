
import { supabase } from './lib/supabaseClient'

async function testConnection() {
  const { data, error } = await supabase
    .from('items')
    .select('id')
    .limit(1)

  if (error) {
    console.error('SUPABASE CONNECTION FAILED:', error.message)
    return
  }

  console.log('SUPABASE CONNECTION SUCCESSFUL!')
  console.log('Database response:', data)
}

testConnection()
