// Cole aqui a configuração do app Web do seu projeto Firebase
// (Console do Firebase → Configurações do projeto → Seus apps → SDK setup and configuration → Config).
// Esses valores não são secretos: a proteção dos dados vem das regras em firestore.rules.
// Enquanto apiKey estiver vazio, o app roda em "modo de teste", salvando só neste aparelho.
export const FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};
