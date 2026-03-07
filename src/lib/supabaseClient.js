import { createClient } from '@supabase/supabase-js'
import { S3Client } from '@aws-sdk/client-s3'
import { env as publicEnv } from '$env/dynamic/public'
import { env as privateEnv } from '$env/dynamic/private'

const supabaseUrl = publicEnv.PUBLIC_SUPABASE_URL || 'https://mraapvdjfhdsyjalswyv.supabase.co'
const supabaseAnonKey = publicEnv.PUBLIC_SUPABASE_ANON_KEY || 'SUBNSTITUA_ANON_KEY'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// S3 Configuration
export const s3Config = {
    endpoint: privateEnv.S3_ENDPOINT || 'https://mraapvdjfhdsyjalswyv.storage.supabase.co/storage/v1/s3',
    region: privateEnv.S3_REGION || 'us-east-1',
    credentials: {
        accessKeyId: privateEnv.S3_ACCESS_KEY_ID || '16154f29cbb733639a2918cfeebcc19e',
        secretAccessKey: privateEnv.S3_SECRET_ACCESS_KEY || '3f059a090060269719ebc8a6301105a9e62c606dadb15ee105f0f93adc3f832e'
    },
    forcePathStyle: true
}

export const s3 = new S3Client(s3Config)
