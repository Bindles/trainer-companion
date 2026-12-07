/** UUID v7-shaped ids without a dependency; sync-safe and sortable by time. */
export function newId(now = Date.now()): string {
  const random = () => Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0');
  const time = now.toString(16).padStart(12, '0').slice(-12);
  const variant = (8 + Math.floor(Math.random() * 4)).toString(16);
  const tail = random().slice(0, 3);
  return `${time.slice(0, 8)}-${time.slice(8, 12)}-7${random().slice(0, 3)}-${variant}${tail}-${random()}${random().slice(0, 4)}`;
}
