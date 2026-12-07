/** Supabase schemas in the field may return either BOOLEAN or legacy TEXT. */
export function parseSetupRequired(value: unknown): boolean {
    if (value === true || value === 'true') return true;
    if (value === false || value === 'false') return false;
    throw new Error('Invalid setup status returned by database');
}

function canUseLegacySetupCheck(error: any): boolean {
    const message = `${error?.message || ''} ${error?.details || ''}`.toLowerCase();
    return message.includes('is_setup_required')
        || message.includes('schema cache')
        || (message.includes('operator does not exist') && message.includes('uuid = text'));
}

// A deployment uses one Supabase project: any existing admin blocks setup,
// even when that admin belongs to an older installation ID.
export async function readSetupRequired(supabase: any, installationId: string): Promise<boolean> {
    const scoped = await supabase.rpc('is_setup_required', { target_installation_id: installationId });
    if (scoped.error && !canUseLegacySetupCheck(scoped.error)) throw scoped.error;
    if (!scoped.error && !parseSetupRequired(scoped.data)) return false;

    const global = await supabase.rpc('is_setup_required');
    if (global.error) throw global.error;
    return parseSetupRequired(global.data);
}
