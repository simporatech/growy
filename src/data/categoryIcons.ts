import { Locale } from '../context/AuthContext';

export type CategoryIconGroup =
  | 'food'
  | 'transport'
  | 'home'
  | 'health'
  | 'shopping'
  | 'finance'
  | 'education'
  | 'family'
  | 'digital';

export const CATEGORY_ICON_GROUPS: CategoryIconGroup[] = [
  'food',
  'transport',
  'home',
  'health',
  'shopping',
  'finance',
  'education',
  'family',
  'digital',
];

export interface CategoryIconEntry {
  id: string;
  label: { en: string; es: string };
  group: CategoryIconGroup;
  keywords: string[];
}

export function normalizeIconSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Single source of truth for Growy's selectable icon catalog (108 icons).
 * All original IDs from earlier versions are preserved for full DB backwards-compatibility.
 */
export const CATEGORY_ICONS: CategoryIconEntry[] = [
  // ── Food & Drinks (12) ─────────────────────────────────────────────────────
  { id: 'utensils', label: { en: 'Food & Dining', es: 'Comida' }, group: 'food', keywords: ['food', 'dining', 'restaurant', 'lunch', 'dinner', 'meal', 'comida', 'almuerzo', 'cena', 'restaurante', 'comer'] },
  { id: 'shopping-cart', label: { en: 'Groceries', es: 'Supermercado' }, group: 'food', keywords: ['groceries', 'supermarket', 'market', 'supermercado', 'despensa', 'mercado', 'viveres', 'mandado'] },
  { id: 'coffee', label: { en: 'Coffee', es: 'Café' }, group: 'food', keywords: ['coffee', 'cafe', 'espresso', 'latte', 'starbucks', 'cafeteria', 'desayuno'] },
  { id: 'pizza', label: { en: 'Pizza', es: 'Pizza' }, group: 'food', keywords: ['pizza', 'fast food', 'delivery', 'comida rapida', 'domicilio'] },
  { id: 'sandwich', label: { en: 'Fast Food', es: 'Comida rápida' }, group: 'food', keywords: ['fast food', 'burger', 'sandwich', 'snack', 'hamburguesa', 'comida rapida', 'antojo'] },
  { id: 'croissant', label: { en: 'Bakery', es: 'Panadería' }, group: 'food', keywords: ['bakery', 'bread', 'pastry', 'breakfast', 'panaderia', 'pan', 'reposteria', 'pastel'] },
  { id: 'beer', label: { en: 'Beer & Bar', es: 'Cerveza y Bar' }, group: 'food', keywords: ['beer', 'bar', 'pub', 'drinks', 'cerveza', 'trago', 'salidas', 'birra'] },
  { id: 'wine', label: { en: 'Wine & Social', es: 'Vino y Salidas' }, group: 'food', keywords: ['wine', 'social', 'bar', 'drinks', 'vino', 'salidas', 'bebidas', 'fiesta', 'noche'] },
  { id: 'apple', label: { en: 'Fruit & Produce', es: 'Frutas' }, group: 'food', keywords: ['fruit', 'produce', 'healthy', 'organic', 'fruta', 'verdura', 'sano', 'organico'] },
  { id: 'cup-soda', label: { en: 'Drinks & Soda', es: 'Bebidas' }, group: 'food', keywords: ['drinks', 'soda', 'juice', 'beverage', 'bebidas', 'refresco', 'jugo', 'agua'] },
  { id: 'cake', label: { en: 'Desserts', es: 'Postres' }, group: 'food', keywords: ['cake', 'dessert', 'sweets', 'birthday', 'postre', 'pastel', 'dulce', 'helado'] },
  { id: 'soup', label: { en: 'Home Meals', es: 'Comida casera' }, group: 'food', keywords: ['soup', 'meal', 'cook', 'kitchen', 'sopa', 'almuerzo', 'cocina', 'casera'] },

  // ── Transport & Auto (12) ──────────────────────────────────────────────────
  { id: 'car', label: { en: 'Car & Auto', es: 'Carro / Auto' }, group: 'transport', keywords: ['car', 'auto', 'vehicle', 'drive', 'carro', 'auto', 'vehiculo', 'coche'] },
  { id: 'fuel', label: { en: 'Fuel & Gas', es: 'Gasolina' }, group: 'transport', keywords: ['fuel', 'gas', 'gasoline', 'petrol', 'gasolina', 'combustible', 'diesel'] },
  { id: 'bus', label: { en: 'Bus & Transit', es: 'Bus / Transporte' }, group: 'transport', keywords: ['bus', 'transit', 'transport', 'commute', 'transporte', 'bus', 'camion', 'pasaje'] },
  { id: 'train-front', label: { en: 'Train & Metro', es: 'Tren / Metro' }, group: 'transport', keywords: ['train', 'metro', 'subway', 'rail', 'tren', 'metro', 'ferrocarril'] },
  { id: 'plane', label: { en: 'Flights', es: 'Vuelos' }, group: 'transport', keywords: ['plane', 'flight', 'flights', 'airport', 'airfare', 'vuelo', 'avion', 'aeropuerto', 'viaje'] },
  { id: 'bike', label: { en: 'Bike & Cycling', es: 'Bicicleta' }, group: 'transport', keywords: ['bike', 'bicycle', 'cycling', 'scooter', 'bicicleta', 'bici', 'ciclismo'] },
  { id: 'car-taxi-front', label: { en: 'Taxi & Uber', es: 'Taxi / Uber' }, group: 'transport', keywords: ['taxi', 'uber', 'rideshare', 'cab', 'indrive', 'didi', 'uber', 'taxi', 'carrera'] },
  { id: 'circle-parking', label: { en: 'Parking', es: 'Parqueo' }, group: 'transport', keywords: ['parking', 'garage', 'valet', 'parqueo', 'estacionamiento'] },
  { id: 'route', label: { en: 'Tolls & Roads', es: 'Peajes' }, group: 'transport', keywords: ['toll', 'tolls', 'highway', 'road', 'peaje', 'carretera', 'ruta'] },
  { id: 'ship', label: { en: 'Ferry & Cruise', es: 'Barco / Ferry' }, group: 'transport', keywords: ['ship', 'boat', 'ferry', 'cruise', 'barco', 'ferry', 'crucero'] },
  { id: 'wrench', label: { en: 'Auto Maintenance', es: 'Mantenimiento' }, group: 'transport', keywords: ['wrench', 'repair', 'maintenance', 'mechanic', 'taller', 'mecanico', 'reparacion', 'repuesto', 'mantenimiento'] },
  { id: 'package', label: { en: 'Deliveries', es: 'Envíos' }, group: 'transport', keywords: ['delivery', 'package', 'shipping', 'courier', 'envio', 'paquete', 'flete', 'courier'] },

  // ── Home & Utilities (12) ──────────────────────────────────────────────────
  { id: 'home', label: { en: 'Housing & Home', es: 'Vivienda' }, group: 'home', keywords: ['home', 'house', 'housing', 'mortgage', 'vivienda', 'casa', 'hogar', 'hipoteca'] },
  { id: 'key-round', label: { en: 'Rent & Lease', es: 'Alquiler / Renta' }, group: 'home', keywords: ['rent', 'lease', 'key', 'apartment', 'renta', 'alquiler', 'apartamento', 'depa', 'llave'] },
  { id: 'zap', label: { en: 'Electricity', es: 'Luz / Energía' }, group: 'home', keywords: ['electricity', 'electric', 'power', 'utilities', 'energy', 'bill', 'luz', 'energia', 'electricidad', 'recibo', 'servicios'] },
  { id: 'lightbulb', label: { en: 'Power & Lighting', es: 'Energía' }, group: 'home', keywords: ['light', 'power', 'electricity', 'bill', 'luz', 'energia', 'electricidad', 'foco', 'servicio'] },
  { id: 'droplets', label: { en: 'Water', es: 'Agua' }, group: 'home', keywords: ['water', 'utility', 'bill', 'agua', 'sanaa', 'recibo'] },
  { id: 'wifi', label: { en: 'Internet & WiFi', es: 'Internet' }, group: 'home', keywords: ['wifi', 'internet', 'fiber', 'broadband', 'fibra', 'red', 'cable'] },
  { id: 'phone-call', label: { en: 'Landline / Phone', es: 'Teléfono' }, group: 'home', keywords: ['phone', 'call', 'line', 'telefono', 'llamada', 'linea'] },
  { id: 'tv', label: { en: 'TV & Streaming', es: 'TV / Cable' }, group: 'home', keywords: ['tv', 'cable', 'streaming', 'netflix', 'disney', 'television'] },
  { id: 'sofa', label: { en: 'Furniture', es: 'Muebles' }, group: 'home', keywords: ['furniture', 'sofa', 'decor', 'home', 'muebles', 'sala', 'decoracion'] },
  { id: 'hammer', label: { en: 'Home Repairs', es: 'Reparaciones' }, group: 'home', keywords: ['hammer', 'tools', 'repair', 'remodel', 'reparaciones', 'herramientas', 'remodelacion', 'obra'] },
  { id: 'spray-can', label: { en: 'Cleaning', es: 'Limpieza' }, group: 'home', keywords: ['cleaning', 'supplies', 'laundry', 'limpieza', 'aseo', 'lavanderia'] },
  { id: 'trash-2', label: { en: 'Trash & Waste', es: 'Basura' }, group: 'home', keywords: ['trash', 'garbage', 'waste', 'municipality', 'basura', 'aseo', 'municipal'] },

  // ── Health & Wellness (10) ─────────────────────────────────────────────────
  { id: 'heart-pulse', label: { en: 'Health', es: 'Salud' }, group: 'health', keywords: ['health', 'medical', 'heart', 'wellness', 'salud', 'medico', 'bienestar'] },
  { id: 'hospital', label: { en: 'Hospital & Clinic', es: 'Hospital' }, group: 'health', keywords: ['hospital', 'clinic', 'emergency', 'doctor', 'hospital', 'clinica', 'emergencia', 'consulta'] },
  { id: 'pill', label: { en: 'Pharmacy', es: 'Farmacia' }, group: 'health', keywords: ['pill', 'pharmacy', 'medicine', 'drugs', 'farmacia', 'medicina', 'pastilla', 'receta'] },
  { id: 'stethoscope', label: { en: 'Doctor Visit', es: 'Consulta médica' }, group: 'health', keywords: ['doctor', 'stethoscope', 'checkup', 'clinic', 'doctor', 'medico', 'consulta', 'clinica'] },
  { id: 'dumbbell', label: { en: 'Gym & Fitness', es: 'Gimnasio' }, group: 'health', keywords: ['gym', 'fitness', 'workout', 'exercise', 'sport', 'gimnasio', 'ejercicio', 'deporte', 'pesas'] },
  { id: 'brain', label: { en: 'Therapy & Mind', es: 'Terapia' }, group: 'health', keywords: ['therapy', 'mental', 'psychologist', 'mind', 'terapia', 'psicologo', 'salud mental'] },
  { id: 'smile', label: { en: 'Dental', es: 'Dentista' }, group: 'health', keywords: ['dental', 'dentist', 'teeth', 'braces', 'dentista', 'odontologo', 'dientes'] },
  { id: 'glasses', label: { en: 'Eye & Vision', es: 'Lentes / Óptica' }, group: 'health', keywords: ['eye', 'vision', 'glasses', 'optometrist', 'lentes', 'optica', 'ojos', 'gafas'] },
  { id: 'leaf', label: { en: 'Spa & Wellness', es: 'Spa / Natural' }, group: 'health', keywords: ['spa', 'wellness', 'nature', 'skincare', 'spa', 'natural', 'relajacion', 'bienestar'] },
  { id: 'heart-handshake', label: { en: 'Charity & Care', es: 'Donaciones' }, group: 'health', keywords: ['charity', 'donation', 'giving', 'help', 'donacion', 'caridad', 'ofrenda', 'ayuda'] },

  // ── Shopping & Lifestyle (14) ──────────────────────────────────────────────
  { id: 'shopping-bag', label: { en: 'Shopping', es: 'Compras' }, group: 'shopping', keywords: ['shopping', 'retail', 'mall', 'store', 'compras', 'tienda', 'mall', 'centro comercial'] },
  { id: 'shirt', label: { en: 'Clothing', es: 'Ropa' }, group: 'shopping', keywords: ['clothing', 'clothes', 'apparel', 'fashion', 'shoes', 'ropa', 'moda', 'zapatos', 'camisa'] },
  { id: 'tag', label: { en: 'Deals & Tags', es: 'Ofertas' }, group: 'shopping', keywords: ['tag', 'sale', 'discount', 'price', 'oferta', 'descuento', 'compra'] },
  { id: 'gift', label: { en: 'Gifts', es: 'Regalos' }, group: 'shopping', keywords: ['gift', 'gifts', 'present', 'birthday', 'regalo', 'cumpleanos', 'detalle'] },
  { id: 'watch', label: { en: 'Accessories', es: 'Accesorios' }, group: 'shopping', keywords: ['watch', 'jewelry', 'accessories', 'luxury', 'reloj', 'joyeria', 'accesorios'] },
  { id: 'scissors', label: { en: 'Salon & Barber', es: 'Peluquería' }, group: 'shopping', keywords: ['salon', 'haircut', 'barber', 'scissors', 'peluqueria', 'barberia', 'corte', 'cabello', 'salon'] },
  { id: 'camera', label: { en: 'Photography', es: 'Fotografía' }, group: 'shopping', keywords: ['camera', 'photo', 'hobby', 'video', 'camara', 'fotografia', 'pasatiempo'] },
  { id: 'headphones', label: { en: 'Audio & Gear', es: 'Audífonos' }, group: 'shopping', keywords: ['headphones', 'audio', 'podcast', 'music', 'audifonos', 'audio', 'podcast'] },
  { id: 'gamepad-2', label: { en: 'Gaming', es: 'Videojuegos' }, group: 'shopping', keywords: ['gaming', 'games', 'ps5', 'xbox', 'steam', 'videojuegos', 'juegos', 'consola'] },
  { id: 'music', label: { en: 'Music & Concerts', es: 'Música' }, group: 'shopping', keywords: ['music', 'spotify', 'concert', 'album', 'musica', 'concierto', 'cancion'] },
  { id: 'film', label: { en: 'Movies & Cinema', es: 'Cine' }, group: 'shopping', keywords: ['film', 'movie', 'cinema', 'entertainment', 'cine', 'pelicula', 'entretenimiento'] },
  { id: 'ticket', label: { en: 'Events & Tickets', es: 'Eventos' }, group: 'shopping', keywords: ['ticket', 'event', 'concert', 'show', 'entrada', 'boleto', 'evento', 'concierto'] },
  { id: 'sparkles', label: { en: 'Personal Care', es: 'Cuidado personal' }, group: 'shopping', keywords: ['beauty', 'personal care', 'makeup', 'cosmetics', 'belleza', 'cuidado personal', 'maquillaje'] },
  { id: 'store', label: { en: 'Store & Sales', es: 'Tienda / Ventas' }, group: 'shopping', keywords: ['store', 'shop', 'business', 'sales', 'revenue', 'tienda', 'negocio', 'ventas'] },

  // ── Finance, Bills & Debt (16) ─────────────────────────────────────────────
  { id: 'wallet', label: { en: 'Wallet', es: 'Billetera' }, group: 'finance', keywords: ['wallet', 'cash', 'money', 'billetera', 'efectivo', 'dinero', 'cartera'] },
  { id: 'credit-card', label: { en: 'Credit Card', es: 'Tarjeta' }, group: 'finance', keywords: ['credit card', 'card', 'visa', 'mastercard', 'tarjeta', 'credito', 'debito', 'pago'] },
  { id: 'banknote', label: { en: 'Cash & Bills', es: 'Efectivo' }, group: 'finance', keywords: ['banknote', 'cash', 'bill', 'money', 'efectivo', 'billete', 'dinero'] },
  { id: 'coins', label: { en: 'Coins & Interest', es: 'Monedas / Interés' }, group: 'finance', keywords: ['coins', 'dividends', 'interest', 'change', 'monedas', 'dividendos', 'intereses'] },
  { id: 'piggy-bank', label: { en: 'Savings Goal', es: 'Ahorro' }, group: 'finance', keywords: ['savings', 'goal', 'piggy', 'emergency', 'ahorro', 'meta', 'alcancia', 'emergencia'] },
  { id: 'vault', label: { en: 'Reserve Fund', es: 'Reserva' }, group: 'finance', keywords: ['vault', 'reserve', 'safe', 'fund', 'reserva', 'boveda', 'fondo', 'seguro'] },
  { id: 'landmark', label: { en: 'Bank & Loans', es: 'Banco / Préstamo' }, group: 'finance', keywords: ['bank', 'loan', 'debt', 'fee', 'mortgage', 'banco', 'prestamo', 'deuda', 'cuota', 'financiera'] },
  { id: 'receipt', label: { en: 'Receipts & Bills', es: 'Recibos' }, group: 'finance', keywords: ['receipt', 'bill', 'tax', 'taxes', 'recibo', 'factura', 'impuesto', 'pago'] },
  { id: 'file-text', label: { en: 'Invoices', es: 'Facturas' }, group: 'finance', keywords: ['invoice', 'contract', 'document', 'bill', 'factura', 'documento', 'contrato'] },
  { id: 'calculator', label: { en: 'Accounting', es: 'Contabilidad' }, group: 'finance', keywords: ['calculator', 'accounting', 'budget', 'math', 'contabilidad', 'calculadora', 'presupuesto'] },
  { id: 'trending-up', label: { en: 'Investments', es: 'Inversiones' }, group: 'finance', keywords: ['investments', 'growth', 'stocks', 'profit', 'inversiones', 'acciones', 'ganancia', 'rendimiento'] },
  { id: 'line-chart', label: { en: 'Trading & Yield', es: 'Rendimientos' }, group: 'finance', keywords: ['trading', 'yield', 'returns', 'chart', 'rendimientos', 'bolsa', 'crypto'] },
  { id: 'percent', label: { en: 'Interest & APR', es: 'Intereses / Tasa' }, group: 'finance', keywords: ['percent', 'interest', 'apr', 'rate', 'commission', 'interes', 'tasa', 'porcentaje', 'comision'] },
  { id: 'shield-check', label: { en: 'Insurance', es: 'Seguros' }, group: 'finance', keywords: ['insurance', 'coverage', 'protection', 'policy', 'seguro', 'poliza', 'cobertura'] },
  { id: 'scale', label: { en: 'Taxes & Legal', es: 'Impuestos / Legal' }, group: 'finance', keywords: ['taxes', 'legal', 'lawyer', 'accounting', 'impuestos', 'legal', 'abogado', 'sar', 'isr'] },
  { id: 'briefcase', label: { en: 'Salary & Income', es: 'Salario' }, group: 'finance', keywords: ['salary', 'payroll', 'income', 'job', 'wage', 'salario', 'sueldo', 'nomina', 'quincena', 'pago'] },

  // ── Education & Work (11) ──────────────────────────────────────────────────
  { id: 'graduation-cap', label: { en: 'Education', es: 'Educación' }, group: 'education', keywords: ['education', 'tuition', 'college', 'university', 'school', 'uni', 'universidad', 'colegio', 'escuela', 'mensualidad', 'educacion'] },
  { id: 'book-open', label: { en: 'Books & Study', es: 'Libros' }, group: 'education', keywords: ['books', 'reading', 'study', 'course', 'libros', 'lectura', 'estudio', 'curso'] },
  { id: 'laptop', label: { en: 'Laptop & Freelance', es: 'Laptop / Trabajo' }, group: 'education', keywords: ['laptop', 'computer', 'freelance', 'remote', 'work', 'computadora', 'trabajo', 'remoto', 'consultoria'] },
  { id: 'code-2', label: { en: 'Software & Dev', es: 'Programación' }, group: 'education', keywords: ['code', 'dev', 'software', 'programming', 'codigo', 'desarrollo', 'programacion', 'tech'] },
  { id: 'pen-tool', label: { en: 'Design & Writing', es: 'Diseño / Útiles' }, group: 'education', keywords: ['pen', 'design', 'writing', 'supplies', 'utiles', 'diseno', 'lapiz', 'papeleria'] },
  { id: 'globe', label: { en: 'Online / Global', es: 'Global / Web' }, group: 'education', keywords: ['globe', 'world', 'web', 'online', 'international', 'global', 'internacional', 'web'] },
  { id: 'languages', label: { en: 'Languages', es: 'Idiomas' }, group: 'education', keywords: ['language', 'english', 'spanish', 'course', 'idioma', 'ingles', 'clases'] },
  { id: 'award', label: { en: 'Bonus & Awards', es: 'Bonos' }, group: 'education', keywords: ['bonus', 'award', 'certificate', 'reward', 'bono', 'aguinaldo', 'premio', 'certificado'] },
  { id: 'building-2', label: { en: 'Office & Rental', es: 'Oficina / Renta' }, group: 'education', keywords: ['office', 'building', 'rental', 'company', 'oficina', 'edificio', 'alquiler', 'empresa'] },
  { id: 'badge-dollar-sign', label: { en: 'Commissions', es: 'Comisiones' }, group: 'education', keywords: ['commission', 'payout', 'bonus', 'comision', 'pago', 'venta'] },
  { id: 'rocket', label: { en: 'Side Hustle', es: 'Proyecto extra' }, group: 'education', keywords: ['side hustle', 'startup', 'project', 'emprendimiento', 'proyecto', 'negocio'] },

  // ── Family, Pets & Travel (10) ─────────────────────────────────────────────
  { id: 'baby', label: { en: 'Baby & Kids', es: 'Bebé / Hijos' }, group: 'family', keywords: ['baby', 'kids', 'childcare', 'school', 'bebe', 'hijos', 'ninos', 'guarderia', 'panales'] },
  { id: 'paw-print', label: { en: 'Pets', es: 'Mascotas' }, group: 'family', keywords: ['pets', 'dog', 'cat', 'vet', 'food', 'mascotas', 'perro', 'gato', 'veterinario'] },
  { id: 'users', label: { en: 'Family', es: 'Familia' }, group: 'family', keywords: ['family', 'support', 'team', 'parents', 'familia', 'apoyo', 'padres', 'remesa'] },
  { id: 'compass', label: { en: 'Explore & Trips', es: 'Paseos' }, group: 'family', keywords: ['compass', 'explore', 'trip', 'travel', 'paseo', 'viaje', 'aventura', 'turismo'] },
  { id: 'map-pin', label: { en: 'Places & Local', es: 'Lugares' }, group: 'family', keywords: ['map', 'pin', 'location', 'visit', 'mapa', 'lugar', 'ubicacion'] },
  { id: 'luggage', label: { en: 'Luggage & Travel', es: 'Equipaje / Viaje' }, group: 'family', keywords: ['luggage', 'suitcase', 'travel', 'vacation', 'maleta', 'equipaje', 'vacaciones', 'viaje'] },
  { id: 'umbrella', label: { en: 'Beach & Leisure', es: 'Playa' }, group: 'family', keywords: ['beach', 'umbrella', 'vacation', 'summer', 'playa', 'vacaciones', 'verano'] },
  { id: 'mountain', label: { en: 'Hiking & Outdoor', es: 'Montaña' }, group: 'family', keywords: ['mountain', 'hiking', 'outdoor', 'nature', 'montana', 'senderismo', 'naturaleza'] },
  { id: 'tent', label: { en: 'Camping', es: 'Camping' }, group: 'family', keywords: ['tent', 'camping', 'outdoor', 'trip', 'campamento', 'camping', 'carpa'] },
  { id: 'bed-double', label: { en: 'Hotel & Stay', es: 'Hotel' }, group: 'family', keywords: ['hotel', 'airbnb', 'stay', 'lodging', 'hotel', 'hospedaje', 'estadia', 'airbnb'] },

  // ── Subscriptions & Digital (11) ───────────────────────────────────────────
  { id: 'cloud', label: { en: 'Cloud Storage', es: 'Nube' }, group: 'digital', keywords: ['cloud', 'icloud', 'google', 'dropbox', 'storage', 'nube', 'almacenamiento', 'drive'] },
  { id: 'server', label: { en: 'Hosting & Servers', es: 'Servidor / Hosting' }, group: 'digital', keywords: ['server', 'hosting', 'domain', 'aws', 'vercel', 'servidor', 'hosting', 'dominio'] },
  { id: 'smartphone', label: { en: 'Mobile & Apps', es: 'Celular / Apps' }, group: 'digital', keywords: ['smartphone', 'mobile', 'cell', 'apps', 'telefono', 'celular', 'plan', 'recarga'] },
  { id: 'lock', label: { en: 'Security & VPN', es: 'Seguridad / VPN' }, group: 'digital', keywords: ['lock', 'security', 'vpn', 'password', 'seguridad', 'vpn', 'privacidad'] },
  { id: 'bell', label: { en: 'Alerts & Reminders', es: 'Alertas' }, group: 'digital', keywords: ['bell', 'alert', 'reminder', 'notification', 'alerta', 'recordatorio', 'aviso'] },
  { id: 'calendar', label: { en: 'Schedule & Dues', es: 'Calendario' }, group: 'digital', keywords: ['calendar', 'schedule', 'monthly', 'date', 'calendario', 'fecha', 'mensual', 'vencimiento'] },
  { id: 'repeat', label: { en: 'Recurring', es: 'Suscripciones' }, group: 'digital', keywords: ['repeat', 'recurring', 'subscription', 'auto', 'recurrente', 'suscripcion', 'mensualidad'] },
  { id: 'crown', label: { en: 'Premium & VIP', es: 'Premium / VIP' }, group: 'digital', keywords: ['crown', 'premium', 'vip', 'pro', 'royalties', 'premium', 'vip', 'regalias'] },
  { id: 'star', label: { en: 'Favorites', es: 'Favoritos' }, group: 'digital', keywords: ['star', 'favorite', 'priority', 'estrella', 'favorito', 'destacado'] },
  { id: 'rotate-ccw', label: { en: 'Refunds', es: 'Reembolsos' }, group: 'digital', keywords: ['refund', 'cashback', 'return', 'reembolso', 'devolucion', 'cashback'] },
  { id: 'check-circle-2', label: { en: 'Completed / Other', es: 'Otros' }, group: 'digital', keywords: ['other', 'general', 'misc', 'check', 'otro', 'general', 'varios'] },
];

const CATEGORY_ICON_MAP = new Map(CATEGORY_ICONS.map((item) => [item.id, item]));

export function getCategoryIconById(id: string): CategoryIconEntry {
  return CATEGORY_ICON_MAP.get(id) ?? CATEGORY_ICON_MAP.get('utensils')!;
}

export function getCategoryIconLabel(entry: CategoryIconEntry, language: Locale): string {
  return entry.label[language] ?? entry.label.en;
}
