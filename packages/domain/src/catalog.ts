import type { CategoryId, Instruction, PersonRole } from './types.js';

export interface Category {
  id: CategoryId;
  name: string;
  question: string;
  hint: string;
  defaultInstruction: Instruction;
  guide: readonly string[];
}

export interface Service {
  id: string;
  category: CategoryId;
  label: string;
  guide?: readonly string[];
}

export const CATEGORIES: readonly Category[] = [
  {
    id: 'archivos',
    name: 'Archivos y recuerdos',
    question: '¿Dónde están tus fotografías?',
    hint: 'Las de siempre: bodas, vacaciones, la infancia de tus hijos.',
    defaultInstruction: 'entregar',
    guide: [
      'Descarga una copia completa antes de cancelar nada.',
      'Si el servicio tiene suscripción de pago, no la canceles hasta terminar la descarga.',
    ],
  },
  {
    id: 'identidad',
    name: 'Identidad digital',
    question: '¿En qué redes tienes cuenta?',
    hint: 'Aunque no entres desde hace años, la cuenta sigue ahí.',
    defaultInstruction: 'conmemorativa',
    guide: [
      'Busca en el centro de ayuda del servicio el formulario para personas fallecidas.',
      'Ten a mano el certificado de defunción y un documento que acredite tu relación.',
    ],
  },
  {
    id: 'suscripciones',
    name: 'Servicios y suscripciones',
    question: '¿Qué pagas cada mes sin pensarlo?',
    hint: 'Estos son los que la familia sigue pagando durante meses.',
    defaultInstruction: 'cancelar',
    guide: [
      'Revisa el extracto bancario para confirmar el cargo y su fecha.',
      'Solicita la baja al servicio. Si no la tramitan, pide al banco que devuelva y bloquee el recibo.',
    ],
  },
  {
    id: 'correo',
    name: 'Correo y accesos',
    question: '¿Qué correos usas?',
    hint: 'El correo es la llave: por ahí se recupera todo lo demás.',
    defaultInstruction: 'solicitar_acceso',
    guide: [
      'No cierres el correo hasta haber cancelado o transferido los servicios asociados.',
      'Solicita al proveedor el acceso o la exportación con el certificado de defunción.',
    ],
  },
  {
    id: 'patrimonio',
    name: 'Patrimonio digital',
    question: '¿Tienes algo tuyo publicado en internet?',
    hint: 'Cosas que se pierden si nadie las renueva.',
    defaultInstruction: 'transferir',
    guide: [
      'Comprueba la fecha de renovación: si caduca, se pierde.',
      'Pide al proveedor el cambio de titularidad aportando el certificado de defunción y la declaración de herederos.',
    ],
  },
  {
    id: 'dinero',
    name: 'Dinero',
    question: '¿Dónde está tu dinero?',
    hint: 'No pedimos cifras ni claves. Solo dónde hay que mirar.',
    defaultInstruction: 'solicitar_acceso',
    guide: [
      'Pide el certificado de últimas voluntades y, si no hay testamento, la declaración de herederos.',
      'Contacta con la entidad para comunicar el fallecimiento: bloqueará la cuenta y te dirá qué documentos necesita.',
    ],
  },
  {
    id: 'documentos',
    name: 'Documentos',
    question: '¿Qué papeles importantes existen?',
    hint: 'Registramos dónde están, no el documento en sí.',
    defaultInstruction: 'entregar',
    guide: ['Localiza el original en el lugar indicado en el plan.', 'Entrega una copia a la notaría o gestoría que lleve la herencia.'],
  },
  {
    id: 'dispositivos',
    name: 'Dispositivos',
    question: '¿Qué dispositivos tienes?',
    hint: 'Un móvil bloqueado sin PIN conocido es un muro.',
    defaultInstruction: 'solicitar_acceso',
    guide: [
      'No restablezcas el dispositivo: se perdería lo que no tenga copia.',
      'Si no conoces el código, contacta con el fabricante con el certificado de defunción.',
    ],
  },
];

const google = [
  'Si el titular configuró el Administrador de cuentas inactivas, recibirás un correo de Google con acceso a lo que dejó.',
  'Si no, usa el formulario de Google «Enviar una solicitud relacionada con la cuenta de un usuario fallecido».',
];
const apple = [
  'Si eres Contacto de legado, entra en digital-legacy.apple.com con la clave de acceso que te dejó el titular y el certificado de defunción.',
  'Si no lo eres, Apple solo da acceso con una orden judicial que te nombre heredero.',
];
const meta = [
  'Pide convertir la cuenta en conmemorativa o eliminarla con el formulario de Meta para personas fallecidas.',
  'Si el titular nombró un contacto de legado, esa persona podrá gestionar la cuenta conmemorativa.',
];
const microsoft = [
  'Microsoft cierra la cuenta tras un periodo de inactividad: actúa pronto si quieres conservar OneDrive o el correo.',
  'Para recuperar contenido, contacta con el soporte de Microsoft con el certificado de defunción.',
];

export const SERVICES: readonly Service[] = [
  { id: 'google-photos', category: 'archivos', label: 'Google Photos', guide: google },
  { id: 'icloud-fotos', category: 'archivos', label: 'iCloud', guide: apple },
  { id: 'dropbox', category: 'archivos', label: 'Dropbox' },
  { id: 'onedrive', category: 'archivos', label: 'OneDrive', guide: microsoft },
  { id: 'amazon-photos', category: 'archivos', label: 'Amazon Photos' },
  { id: 'disco-externo-fotos', category: 'archivos', label: 'Disco duro externo' },
  { id: 'nas', category: 'archivos', label: 'NAS en casa' },
  { id: 'movil-sin-copia', category: 'archivos', label: 'Móvil sin copia' },

  { id: 'facebook', category: 'identidad', label: 'Facebook', guide: meta },
  { id: 'instagram', category: 'identidad', label: 'Instagram', guide: meta },
  { id: 'x', category: 'identidad', label: 'X' },
  { id: 'linkedin', category: 'identidad', label: 'LinkedIn' },
  { id: 'tiktok', category: 'identidad', label: 'TikTok' },
  { id: 'youtube', category: 'identidad', label: 'YouTube', guide: google },
  { id: 'whatsapp', category: 'identidad', label: 'WhatsApp' },
  { id: 'pinterest', category: 'identidad', label: 'Pinterest' },

  { id: 'netflix', category: 'suscripciones', label: 'Netflix' },
  { id: 'spotify', category: 'suscripciones', label: 'Spotify' },
  { id: 'amazon-prime', category: 'suscripciones', label: 'Amazon Prime' },
  { id: 'disney', category: 'suscripciones', label: 'Disney+' },
  { id: 'microsoft-365', category: 'suscripciones', label: 'Microsoft 365', guide: microsoft },
  { id: 'adobe', category: 'suscripciones', label: 'Adobe' },
  { id: 'icloud-plus', category: 'suscripciones', label: 'iCloud+', guide: apple },
  { id: 'gimnasio', category: 'suscripciones', label: 'Gimnasio' },
  { id: 'prensa', category: 'suscripciones', label: 'Prensa digital' },

  { id: 'gmail', category: 'correo', label: 'Gmail', guide: google },
  { id: 'outlook', category: 'correo', label: 'Outlook o Hotmail', guide: microsoft },
  { id: 'correo-trabajo', category: 'correo', label: 'Correo del trabajo' },
  { id: 'correo-proveedor', category: 'correo', label: 'Correo del proveedor' },
  { id: 'yahoo', category: 'correo', label: 'Yahoo' },
  { id: 'correo-dominio', category: 'correo', label: 'Correo propio con dominio' },

  { id: 'dominio', category: 'patrimonio', label: 'Un dominio' },
  { id: 'web-blog', category: 'patrimonio', label: 'Una web o blog' },
  { id: 'tienda-online', category: 'patrimonio', label: 'Tienda online' },
  { id: 'canal-youtube', category: 'patrimonio', label: 'Canal de YouTube', guide: google },
  { id: 'cuenta-desarrollador', category: 'patrimonio', label: 'Cuenta de desarrollador' },
  { id: 'hosting', category: 'patrimonio', label: 'Hosting contratado' },

  { id: 'banco-principal', category: 'dinero', label: 'Banco principal' },
  { id: 'segundo-banco', category: 'dinero', label: 'Segundo banco' },
  { id: 'broker', category: 'dinero', label: 'Broker o fondos' },
  { id: 'plan-pensiones', category: 'dinero', label: 'Plan de pensiones' },
  {
    id: 'cripto',
    category: 'dinero',
    label: 'Criptomonedas',
    guide: [
      'Sin la frase de recuperación nadie puede mover los fondos: busca dónde indicó el titular que la guardaba.',
      'Si están en un exchange, contacta con su soporte con el certificado de defunción y la declaración de herederos.',
    ],
  },
  { id: 'paypal', category: 'dinero', label: 'PayPal' },
  { id: 'saldo-apps', category: 'dinero', label: 'Saldo en apps' },

  { id: 'escrituras', category: 'documentos', label: 'Escrituras' },
  { id: 'polizas', category: 'documentos', label: 'Pólizas de seguro' },
  { id: 'testamento', category: 'documentos', label: 'Testamento' },
  { id: 'contratos', category: 'documentos', label: 'Contratos' },
  { id: 'historial-medico', category: 'documentos', label: 'Historial médico' },
  { id: 'titulo-vehiculo', category: 'documentos', label: 'Título de vehículo' },

  { id: 'movil', category: 'dispositivos', label: 'Móvil' },
  { id: 'portatil', category: 'dispositivos', label: 'Portátil' },
  { id: 'tablet', category: 'dispositivos', label: 'Tablet' },
  { id: 'sobremesa', category: 'dispositivos', label: 'Ordenador de sobremesa' },
  { id: 'disco-externo', category: 'dispositivos', label: 'Disco externo' },
  { id: 'gestor-contrasenas', category: 'dispositivos', label: 'Gestor de contraseñas' },
];

export const INSTRUCTIONS: Readonly<Record<Instruction, string>> = {
  conservar: 'Conservar',
  cancelar: 'Cancelar',
  transferir: 'Transferir',
  entregar: 'Entregar',
  borrar: 'Borrar',
  solicitar_acceso: 'Solicitar acceso',
  conmemorativa: 'Convertir en conmemorativa',
};

export const ROLES: Readonly<Record<PersonRole, string>> = {
  heredero_digital: 'Heredero digital',
  pareja: 'Pareja',
  hijo: 'Hijo o hija',
  hermano: 'Hermano o hermana',
  abogado: 'Abogado',
  gestor: 'Gestor',
  amigo: 'Amigo de confianza',
};

const serviceById = new Map(SERVICES.map((s) => [s.id, s]));
const categoryById = new Map(CATEGORIES.map((c) => [c.id, c]));

export function serviceOf(id: string): Service | undefined {
  return serviceById.get(id);
}

export function categoryOf(id: CategoryId): Category {
  const c = categoryById.get(id);
  if (!c) throw new Error(`Categoría desconocida: ${id}`);
  return c;
}

export function servicesIn(category: CategoryId): readonly Service[] {
  return SERVICES.filter((s) => s.category === category);
}
