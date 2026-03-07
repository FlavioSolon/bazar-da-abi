import { supabase, s3 } from '$lib/supabaseClient';
import { fail } from '@sveltejs/kit';
import { PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import sharp from 'sharp';

const SUPABASE_PROJECT = 'mraapvdjfhdsyjalswyv';
const BUCKET = 'products';

export const load = async ({ setHeaders }) => {
    setHeaders({
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
        Expires: '0'
    });

    const { data: products, error } = await supabase
        .from('products')
        .select('*')
        .order('id', { ascending: false });

    if (error) {
        console.error('Error fetching products:', error);
        return { products: [] };
    }

    return { products };
};

// ── Upload helper: convert to WEBP 800×1000 and upload ───────────────────────
/** @param {File} file */
async function uploadFile(file) {
    if (!file || file.size === 0) return null;

    const arrayBuffer = await file.arrayBuffer();
    const inputBuffer = Buffer.from(arrayBuffer);

    let processedBuffer;
    let contentType = 'image/webp';
    let ext = 'webp';

    try {
        processedBuffer = await sharp(inputBuffer)
            .resize({ width: 800, height: 1000, fit: 'cover', withoutEnlargement: true })
            .webp({ quality: 80 })
            .toBuffer();
    } catch (/** @type {any} */ err) {
        console.warn('WEBP conversion failed, uploading as-is:', err.message);
        processedBuffer = inputBuffer;
        contentType = file.type || 'application/octet-stream';
        ext = file.name.split('.').pop() || 'jpg';
    }

    const fileName = `${Date.now()}-${Math.random().toString(36).substring(2)}.${ext}`;

    try {
        await s3.send(
            new PutObjectCommand({
                Bucket: BUCKET,
                Key: fileName,
                Body: processedBuffer,
                ContentType: contentType,
                ACL: 'public-read'
            })
        );
        return `https://${SUPABASE_PROJECT}.supabase.co/storage/v1/object/public/${BUCKET}/${fileName}`;
    } catch (err) {
        console.error('S3 Upload Error:', err);
        throw err;
    }
}

// ── Delete helper ─────────────────────────────────────────────────────────────
async function deleteFileFromUrl(/** @type {string|null|undefined} */ url) {
    if (!url) return;
    try {
        const fileName = url.split('/').pop();
        await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: fileName }));
    } catch (err) {
        console.error('Error deleting image from S3:', err);
    }
}

export const actions = {
    create: async ({ request }) => {
        const formData = await request.formData();
        const title = formData.get('title');
        const price = formData.get('price');
        const buy_link = formData.get('buy_link');
        const category = formData.get('category');
        const description = formData.get('description') || null;
        const size = formData.get('size') || null;
        const color = formData.get('color') || null;
        const width = formData.get('width') || null;
        const length_cm = formData.get('length_cm') || null;
        const quantity = parseInt(formData.get('quantity')?.toString() || '1', 10);

        const image1File = /** @type {File} */ (formData.get('image_1'));

        if (!title || !price || !buy_link || !category || !image1File || image1File.size === 0) {
            return fail(400, { message: 'Por favor, preencha todos os campos obrigatórios.' });
        }

        let image_1, image_2, image_3;
        try {
            image_1 = await uploadFile(/** @type {File} */(formData.get('image_1')));
            image_2 = await uploadFile(/** @type {File} */(formData.get('image_2')));
            image_3 = await uploadFile(/** @type {File} */(formData.get('image_3')));
        } catch {
            return fail(500, { message: 'Erro ao fazer upload da imagem.' });
        }

        const { error } = await supabase.from('products').insert([{
            title, price, image_1, image_2, image_3, buy_link, category,
            description, size, color, width, length_cm, quantity,
            is_visible: true
        }]);

        if (error) {
            console.error('Error creating product:', error);
            // Delete uploaded files since record creation failed
            await Promise.all([
                deleteFileFromUrl(image_1),
                deleteFileFromUrl(image_2),
                deleteFileFromUrl(image_3)
            ]);

            if (error?.code === 'PGRST204') {
                return fail(500, { message: 'Erro de Tabela Desatualizada. Rode o setup_db.sql no Supabase novamente para atualizar.' });
            }
            return fail(500, { message: 'Erro ao criar produto. Tente novamente.' });
        }

        return { success: true };
    },

    delete: async ({ request }) => {
        const formData = await request.formData();
        const id = formData.get('id');
        if (!id) return fail(400, { message: 'ID do produto inválido.' });

        const { data: product } = await supabase
            .from('products')
            .select('image_1, image_2, image_3')
            .eq('id', id)
            .single();

        if (product) {
            await Promise.all([
                deleteFileFromUrl(product.image_1),
                deleteFileFromUrl(product.image_2),
                deleteFileFromUrl(product.image_3)
            ]);
        }

        const { error } = await supabase.from('products').delete().eq('id', id);
        if (error) return fail(500, { message: 'Erro ao deletar produto.' });

        return { success: true };
    },

    toggleVisibility: async ({ request }) => {
        const formData = await request.formData();
        const id = formData.get('id');
        if (!id) return fail(400, { message: 'ID do produto inválido.' });

        const is_visible = formData.get('is_visible') === 'true';
        const { error } = await supabase
            .from('products')
            .update({ is_visible: !is_visible })
            .eq('id', id);

        if (error) return fail(500, { message: 'Erro ao alterar visibilidade.' });
        return { success: true };
    },

    update: async ({ request }) => {
        const formData = await request.formData();
        const id = formData.get('id');
        const title = formData.get('title');
        const price = formData.get('price');
        const buy_link = formData.get('buy_link');
        const category = formData.get('category');
        const description = formData.get('description') || null;
        const size = formData.get('size') || null;
        const color = formData.get('color') || null;
        const width = formData.get('width') || null;
        const length_cm = formData.get('length_cm') || null;
        const quantity = parseInt(formData.get('quantity')?.toString() || '1', 10);

        if (!id || !title || !price || !buy_link || !category) {
            return fail(400, { message: 'Por favor, preencha todos os campos obrigatórios.' });
        }

        const updates = /** @type {Record<string,any>} */ ({ title, price, buy_link, category, description, size, color, width, length_cm, quantity });

        try {
            const i1 = /** @type {File} */ (formData.get('image_1'));
            const i2 = /** @type {File} */ (formData.get('image_2'));
            const i3 = /** @type {File} */ (formData.get('image_3'));
            if (i1 && i1.size > 0) updates.image_1 = await uploadFile(i1);
            if (i2 && i2.size > 0) updates.image_2 = await uploadFile(i2);
            if (i3 && i3.size > 0) updates.image_3 = await uploadFile(i3);
        } catch {
            return fail(500, { message: 'Erro ao fazer upload da imagem.' });
        }

        const { error } = await supabase.from('products').update(updates).eq('id', id);
        if (error) return fail(500, { message: 'Erro ao atualizar produto.' });

        return { success: true };
    },

    updateOrder: async ({ request }) => {
        const formData = await request.formData();
        const orderJson = formData.get('order')?.toString();
        if (!orderJson) return fail(400, { message: 'Dados de ordenação inválidos.' });

        let order;
        try { order = JSON.parse(orderJson); }
        catch { return fail(400, { message: 'Formato de dados inválido.' }); }

        const results = await Promise.all(
            order.map((/** @type {{id:number, position:number}} */ item) =>
                supabase.from('products').update({ position: item.position }).eq('id', item.id)
            )
        );

        if (results.some((r) => r.error)) {
            return fail(500, { message: 'Erro ao salvar a ordem.' });
        }

        return { success: true };
    }
};
