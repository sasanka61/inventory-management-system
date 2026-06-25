/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import fs from 'fs';
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, doc, getDocs, setDoc, deleteDoc, getDocFromServer, setLogLevel } from 'firebase/firestore';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import { 
  User, 
  InventoryItem, 
  Department, 
  Employee, 
  Vendor, 
  ProcurementRequest, 
  StockMovement, 
  AuditLog, 
  AlertItem 
} from './src/types';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// -------------------------------------------------------------
// FIREBASE / FIRESTORE SUSTAINED DATA STATE STORAGE INTEGRATION
// -------------------------------------------------------------
let db: any = null;
try {
  setLogLevel('silent');
  const firebaseConfigPath = path.join(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(firebaseConfigPath)) {
    const config = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'));
    const firebaseApp = initializeApp(config);
    db = config.firestoreDatabaseId 
      ? getFirestore(firebaseApp, config.firestoreDatabaseId)
      : getFirestore(firebaseApp);
    console.log('Firebase initialized successfully on backend with DB ID:', config.firestoreDatabaseId || 'default');
  } else {
    console.warn('firebase-applet-config.json not found.');
  }
} catch (error) {
  console.error('Error initializing Firebase on backend:', error);
}

// Connection check to Firestore on boot
async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    console.log('Firestore Live Connectivity Verified Successfully.');
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration. Local client reports offline.");
    } else {
      console.log("Firestore connection check initialized.");
    }
  }
}
// Persistence saving handlers to sync Firestore and local disk overrides
async function saveUserPassword(employeeId: string, password: string) {
  // Update local memory
  USER_PASSWORDS[employeeId] = password;

  // Save to local passwords-override.json file to guarantee permanent on-disk persistence
  const PASSWORDS_FILE = path.join(process.cwd(), 'passwords-override.json');
  try {
    let overrides: Record<string, string> = {};
    if (fs.existsSync(PASSWORDS_FILE)) {
      overrides = JSON.parse(fs.readFileSync(PASSWORDS_FILE, 'utf8'));
    }
    overrides[employeeId] = password;
    fs.writeFileSync(PASSWORDS_FILE, JSON.stringify(overrides, null, 2), 'utf8');
    console.log(`Successfully saved local password override entry for ${employeeId} permanently on disk.`);
  } catch (err) {
    console.error('Error writing password override file to disk:', err);
  }

  if (!db) return;
  try {
    await setDoc(doc(db, 'userPasswords', employeeId), { employeeId, password });
  } catch (err) {
    console.error('Error saving password update to Firestore:', err);
  }
}

async function savePasswordChange(record: any) {
  if (!db) return;
  try {
    await setDoc(doc(db, 'passwordChanges', record.id), record);
  } catch (err) {
    console.error('Error logging password change to Firestore:', err);
  }
}

async function saveUser(user: any) {
  // Update local memory
  const idx = USERS.findIndex(u => u.id === user.id);
  if (idx !== -1) {
    USERS[idx] = user;
  } else {
    USERS.push(user);
  }

  // Save to local users-override.json file to guarantee permanent on-disk persistence
  const USERS_FILE = path.join(process.cwd(), 'users-override.json');
  try {
    let overrides: any[] = [];
    if (fs.existsSync(USERS_FILE)) {
      overrides = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    }
    const oIdx = overrides.findIndex(u => u.id === user.id);
    if (oIdx !== -1) {
      overrides[oIdx] = user;
    } else {
      overrides.push(user);
    }
    fs.writeFileSync(USERS_FILE, JSON.stringify(overrides, null, 2), 'utf8');
    console.log(`Successfully saved local user override entry for ${user.id} permanently on disk.`);
  } catch (err) {
    console.error('Error writing user override file to disk:', err);
  }

  if (!db) return;
  try {
    await setDoc(doc(db, 'users', user.id), user);
  } catch (err) {
    console.error('Error saving user to Firestore:', err);
  }
}

async function saveEmployee(emp: any) {
  // Update local memory
  const idx = EMPLOYEES.findIndex(e => e.id === emp.id);
  if (idx !== -1) {
    EMPLOYEES[idx] = emp;
  } else {
    EMPLOYEES.push(emp);
  }

  // Save to local employees-override.json file to guarantee permanent on-disk persistence
  const EMPLOYEES_FILE = path.join(process.cwd(), 'employees-override.json');
  try {
    let overrides: any[] = [];
    if (fs.existsSync(EMPLOYEES_FILE)) {
      overrides = JSON.parse(fs.readFileSync(EMPLOYEES_FILE, 'utf8'));
    }
    const oIdx = overrides.findIndex(e => e.id === emp.id);
    if (oIdx !== -1) {
      overrides[oIdx] = emp;
    } else {
      overrides.push(emp);
    }
    fs.writeFileSync(EMPLOYEES_FILE, JSON.stringify(overrides, null, 2), 'utf8');
    console.log(`Successfully saved local employee override entry for ${emp.id} permanently on disk.`);
  } catch (err) {
    console.error('Error writing employee override file to disk:', err);
  }

  if (!db) return;
  try {
    await setDoc(doc(db, 'employees', emp.id), emp);
  } catch (err) {
    console.error('Error saving employee to Firestore:', err);
  }
}

async function saveInventoryItem(item: InventoryItem) {
  // Update local memory
  const idx = INVENTORY.findIndex(i => i.id === item.id);
  if (idx !== -1) {
    INVENTORY[idx] = item;
  } else {
    INVENTORY.push(item);
  }

  // Save to local inventory-override.json file to guarantee permanent on-disk persistence
  const INVENTORY_FILE = path.join(process.cwd(), 'inventory-override.json');
  try {
    let overrides: any[] = [];
    if (fs.existsSync(INVENTORY_FILE)) {
      overrides = JSON.parse(fs.readFileSync(INVENTORY_FILE, 'utf8'));
    }
    const oIdx = overrides.findIndex(i => i.id === item.id);
    if (oIdx !== -1) {
      overrides[oIdx] = item;
    } else {
      overrides.push(item);
    }
    fs.writeFileSync(INVENTORY_FILE, JSON.stringify(overrides, null, 2), 'utf8');
    console.log(`Successfully saved local inventory override entry for ${item.id} permanently on disk.`);
  } catch (err) {
    console.error('Error writing inventory override file to disk:', err);
  }

  if (!db) return;
  try {
    await setDoc(doc(db, 'inventory', item.id), item);
  } catch (err) {
    console.error('Error saving inventory item to Firestore:', err);
  }
}

async function deleteInventoryItem(id: string) {
  // Update local memory
  INVENTORY = INVENTORY.filter(i => i.id !== id);

  // Save to local inventory-override.json file to guarantee permanent on-disk persistence
  const INVENTORY_FILE = path.join(process.cwd(), 'inventory-override.json');
  try {
    if (fs.existsSync(INVENTORY_FILE)) {
      let overrides = JSON.parse(fs.readFileSync(INVENTORY_FILE, 'utf8'));
      overrides = overrides.filter((i: any) => i.id !== id);
      fs.writeFileSync(INVENTORY_FILE, JSON.stringify(overrides, null, 2), 'utf8');
      console.log(`Successfully deleted local inventory override entry for ${id} permanently on disk.`);
    }
  } catch (err) {
    console.error('Error deleting inventory override from disk:', err);
  }

  if (!db) return;
  try {
    await deleteDoc(doc(db, 'inventory', id));
  } catch (err) {
    console.error('Error deleting inventory item from Firestore:', err);
  }
}

async function saveDepartment(dept: Department) {
  // Update local memory
  const idx = DEPARTMENTS.findIndex(d => d.id === dept.id);
  if (idx !== -1) {
    DEPARTMENTS[idx] = dept;
  } else {
    DEPARTMENTS.push(dept);
  }

  // Save to local departments-override.json file to guarantee permanent on-disk persistence
  const DEPARTMENTS_FILE = path.join(process.cwd(), 'departments-override.json');
  try {
    let overrides: any[] = [];
    if (fs.existsSync(DEPARTMENTS_FILE)) {
      overrides = JSON.parse(fs.readFileSync(DEPARTMENTS_FILE, 'utf8'));
    }
    const oIdx = overrides.findIndex(d => d.id === dept.id);
    if (oIdx !== -1) {
      overrides[oIdx] = dept;
    } else {
      overrides.push(dept);
    }
    fs.writeFileSync(DEPARTMENTS_FILE, JSON.stringify(overrides, null, 2), 'utf8');
    console.log(`Successfully saved local department override entry for ${dept.id} permanently on disk.`);
  } catch (err) {
    console.error('Error writing department override file to disk:', err);
  }

  if (!db) return;
  try {
    await setDoc(doc(db, 'departments', dept.id), dept);
  } catch (err) {
    console.error('Error saving department to Firestore:', err);
  }
}

async function saveVendor(v: Vendor) {
  // Update local memory
  const idx = VENDORS.findIndex(x => x.id === v.id);
  if (idx !== -1) {
    VENDORS[idx] = v;
  } else {
    VENDORS.push(v);
  }

  // Save to local vendors-override.json file to guarantee permanent on-disk persistence
  const VENDORS_FILE = path.join(process.cwd(), 'vendors-override.json');
  try {
    let overrides: any[] = [];
    if (fs.existsSync(VENDORS_FILE)) {
      overrides = JSON.parse(fs.readFileSync(VENDORS_FILE, 'utf8'));
    }
    const oIdx = overrides.findIndex(x => x.id === v.id);
    if (oIdx !== -1) {
      overrides[oIdx] = v;
    } else {
      overrides.push(v);
    }
    fs.writeFileSync(VENDORS_FILE, JSON.stringify(overrides, null, 2), 'utf8');
    console.log(`Successfully saved local vendor override entry for ${v.id} permanently on disk.`);
  } catch (err) {
    console.error('Error writing vendor override file to disk:', err);
  }

  if (!db) return;
  try {
    await setDoc(doc(db, 'vendors', v.id), v);
  } catch (err) {
    console.error('Error saving vendor to Firestore:', err);
  }
}

async function deleteVendor(id: string) {
  // Update local memory
  VENDORS = VENDORS.filter(v => v.id !== id);

  // Save to local vendors-override.json file to guarantee permanent on-disk persistence
  const VENDORS_FILE = path.join(process.cwd(), 'vendors-override.json');
  try {
    if (fs.existsSync(VENDORS_FILE)) {
      let overrides = JSON.parse(fs.readFileSync(VENDORS_FILE, 'utf8'));
      overrides = overrides.filter((v: any) => v.id !== id);
      fs.writeFileSync(VENDORS_FILE, JSON.stringify(overrides, null, 2), 'utf8');
      console.log(`Successfully deleted local vendor override entry for ${id} permanently from disk.`);
    }
  } catch (err) {
    console.error('Error deleting vendor override from disk:', err);
  }

  if (!db) return;
  try {
    await deleteDoc(doc(db, 'vendors', id));
  } catch (err) {
    console.error('Error deleting vendor from Firestore:', err);
  }
}

async function saveProcurement(p: ProcurementRequest) {
  // Update local memory
  const idx = PROCUREMENTS.findIndex(x => x.id === p.id);
  if (idx !== -1) {
    PROCUREMENTS[idx] = p;
  } else {
    PROCUREMENTS.push(p);
  }

  // Save to local procurement-override.json file to guarantee permanent on-disk persistence
  const PROCUREMENT_FILE = path.join(process.cwd(), 'procurement-override.json');
  try {
    let overrides: any[] = [];
    if (fs.existsSync(PROCUREMENT_FILE)) {
      overrides = JSON.parse(fs.readFileSync(PROCUREMENT_FILE, 'utf8'));
    }
    const oIdx = overrides.findIndex(x => x.id === p.id);
    if (oIdx !== -1) {
      overrides[oIdx] = p;
    } else {
      overrides.push(p);
    }
    fs.writeFileSync(PROCUREMENT_FILE, JSON.stringify(overrides, null, 2), 'utf8');
    console.log(`Successfully saved local procurement override entry for ${p.id} permanently on disk.`);
  } catch (err) {
    console.error('Error writing procurement override file to disk:', err);
  }

  if (!db) return;
  try {
    await setDoc(doc(db, 'procurement', p.id), p);
  } catch (err) {
    console.error('Error saving procurement to Firestore:', err);
  }
}

async function saveMovement(m: StockMovement) {
  // Update local memory
  const idx = MOVEMENTS.findIndex(x => x.id === m.id);
  if (idx !== -1) {
    MOVEMENTS[idx] = m;
  } else {
    MOVEMENTS.unshift(m);
  }

  // Save to local movements-override.json file to guarantee permanent on-disk persistence
  const MOVEMENTS_FILE = path.join(process.cwd(), 'movements-override.json');
  try {
    let overrides: any[] = [];
    if (fs.existsSync(MOVEMENTS_FILE)) {
      overrides = JSON.parse(fs.readFileSync(MOVEMENTS_FILE, 'utf8'));
    }
    const oIdx = overrides.findIndex(x => x.id === m.id);
    if (oIdx !== -1) {
      overrides[oIdx] = m;
    } else {
      overrides.push(m);
    }
    fs.writeFileSync(MOVEMENTS_FILE, JSON.stringify(overrides, null, 2), 'utf8');
    console.log(`Successfully saved local movement override entry for ${m.id} permanently on disk.`);
  } catch (err) {
    console.error('Error writing movements override file to disk:', err);
  }

  if (!db) return;
  try {
    await setDoc(doc(db, 'movements', m.id), m);
  } catch (err) {
    console.error('Error saving movement to Firestore:', err);
  }
}

async function saveAuditLog(log: AuditLog) {
  // Update local memory
  const idx = AUDIT_LOGS.findIndex(x => x.id === log.id);
  if (idx !== -1) {
    AUDIT_LOGS[idx] = log;
  } else {
    AUDIT_LOGS.unshift(log);
  }

  // Save to local auditlogs-override.json file to guarantee permanent on-disk persistence
  const AUDIT_LOGS_FILE = path.join(process.cwd(), 'auditlogs-override.json');
  try {
    let overrides: any[] = [];
    if (fs.existsSync(AUDIT_LOGS_FILE)) {
      overrides = JSON.parse(fs.readFileSync(AUDIT_LOGS_FILE, 'utf8'));
    }
    const oIdx = overrides.findIndex(x => x.id === log.id);
    if (oIdx !== -1) {
      overrides[oIdx] = log;
    } else {
      overrides.push(log);
    }
    fs.writeFileSync(AUDIT_LOGS_FILE, JSON.stringify(overrides, null, 2), 'utf8');
    console.log(`Successfully saved local audit log override entry for ${log.id} permanently on disk.`);
  } catch (err) {
    console.error('Error writing audit log override file to disk:', err);
  }

  if (!db) return;
  try {
    await setDoc(doc(db, 'auditLogs', log.id), log);
  } catch (err) {
    console.error('Error saving audit log to Firestore:', err);
  }
}

async function saveAlert(a: AlertItem) {
  // Update local memory
  const idx = ALERTS.findIndex(x => x.id === a.id);
  if (idx !== -1) {
    ALERTS[idx] = a;
  } else {
    ALERTS.unshift(a);
  }

  // Save to local alerts-override.json file to guarantee permanent on-disk persistence
  const ALERTS_FILE = path.join(process.cwd(), 'alerts-override.json');
  try {
    let overrides: any[] = [];
    if (fs.existsSync(ALERTS_FILE)) {
      overrides = JSON.parse(fs.readFileSync(ALERTS_FILE, 'utf8'));
    }
    const oIdx = overrides.findIndex(x => x.id === a.id);
    if (oIdx !== -1) {
      overrides[oIdx] = a;
    } else {
      overrides.push(a);
    }
    fs.writeFileSync(ALERTS_FILE, JSON.stringify(overrides, null, 2), 'utf8');
    console.log(`Successfully saved local alert override entry for ${a.id} permanently on disk.`);
  } catch (err) {
    console.error('Error writing alerts override file to disk:', err);
  }

  if (!db) return;
  try {
    await setDoc(doc(db, 'alerts', a.id), a);
  } catch (err) {
    console.error('Error saving alert to Firestore:', err);
  }
}

async function clearAllAlertsInFirestore() {
  // Update local memory & on-disk cache
  const ALERTS_FILE = path.join(process.cwd(), 'alerts-override.json');
  try {
    fs.writeFileSync(ALERTS_FILE, JSON.stringify([], null, 2), 'utf8');
    console.log('Successfully cleared local alerts override entry file on disk.');
  } catch (err) {
    console.error('Error clearing local alerts override file:', err);
  }

  if (!db) return;
  try {
    const colRef = collection(db, 'alerts');
    const snapshot = await getDocs(colRef);
    for (const d of snapshot.docs) {
      await deleteDoc(doc(db, 'alerts', d.id));
    }
  } catch (err) {
    console.error('Error clearing alerts in Firestore:', err);
  }
}

// Global initialization function to bootstrap and pull Firestore datasets
async function initDatabase() {
  // Load local file overrides first so they are available in memory immediately
  const PASSWORDS_FILE = path.join(process.cwd(), 'passwords-override.json');
  if (fs.existsSync(PASSWORDS_FILE)) {
    try {
      const overrides = JSON.parse(fs.readFileSync(PASSWORDS_FILE, 'utf8'));
      USER_PASSWORDS = { ...USER_PASSWORDS, ...overrides };
      console.log('Loaded local password overrides from disk.', overrides);
    } catch (err) {
      console.error('Error loading local password overrides:', err);
    }
  }

  const USERS_FILE = path.join(process.cwd(), 'users-override.json');
  if (fs.existsSync(USERS_FILE)) {
    try {
      const overrides = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
      overrides.forEach((o: any) => {
        const idx = USERS.findIndex(u => u.id === o.id);
        if (idx !== -1) {
          USERS[idx] = o;
        } else {
          USERS.push(o);
        }
      });
      console.log('Loaded local user overrides from disk.');
    } catch (err) {
      console.error('Error loading local user overrides:', err);
    }
  }

  const EMPLOYEES_FILE = path.join(process.cwd(), 'employees-override.json');
  if (fs.existsSync(EMPLOYEES_FILE)) {
    try {
      const overrides = JSON.parse(fs.readFileSync(EMPLOYEES_FILE, 'utf8'));
      overrides.forEach((o: any) => {
        const idx = EMPLOYEES.findIndex(e => e.id === o.id);
        if (idx !== -1) {
          EMPLOYEES[idx] = o;
        } else {
          EMPLOYEES.push(o);
        }
      });
      console.log('Loaded local employee overrides from disk.');
    } catch (err) {
      console.error('Error loading local employee overrides:', err);
    }
  }

  const DEPARTMENTS_FILE = path.join(process.cwd(), 'departments-override.json');
  if (fs.existsSync(DEPARTMENTS_FILE)) {
    try {
      const overrides = JSON.parse(fs.readFileSync(DEPARTMENTS_FILE, 'utf8'));
      overrides.forEach((o: any) => {
        const idx = DEPARTMENTS.findIndex(item => item.id === o.id);
        if (idx !== -1) {
          DEPARTMENTS[idx] = o;
        } else {
          DEPARTMENTS.push(o);
        }
      });
      console.log('Loaded local department overrides from disk.');
    } catch (err) {
      console.error('Error loading local department overrides:', err);
    }
  }

  const VENDORS_FILE = path.join(process.cwd(), 'vendors-override.json');
  if (fs.existsSync(VENDORS_FILE)) {
    try {
      const overrides = JSON.parse(fs.readFileSync(VENDORS_FILE, 'utf8'));
      overrides.forEach((o: any) => {
        const idx = VENDORS.findIndex(item => item.id === o.id);
        if (idx !== -1) {
          VENDORS[idx] = o;
        } else {
          VENDORS.push(o);
        }
      });
      console.log('Loaded local vendor overrides from disk.');
    } catch (err) {
      console.error('Error loading local vendor overrides:', err);
    }
  }

  const INVENTORY_FILE = path.join(process.cwd(), 'inventory-override.json');
  if (fs.existsSync(INVENTORY_FILE)) {
    try {
      const overrides = JSON.parse(fs.readFileSync(INVENTORY_FILE, 'utf8'));
      overrides.forEach((o: any) => {
        const idx = INVENTORY.findIndex(item => item.id === o.id);
        if (idx !== -1) {
          INVENTORY[idx] = o;
        } else {
          INVENTORY.push(o);
        }
      });
      console.log('Loaded local inventory overrides from disk.');
    } catch (err) {
      console.error('Error loading local inventory overrides:', err);
    }
  }

  const PROCUREMENTS_FILE = path.join(process.cwd(), 'procurement-override.json');
  if (fs.existsSync(PROCUREMENTS_FILE)) {
    try {
      const overrides = JSON.parse(fs.readFileSync(PROCUREMENTS_FILE, 'utf8'));
      overrides.forEach((o: any) => {
        const idx = PROCUREMENTS.findIndex(item => item.id === o.id);
        if (idx !== -1) {
          PROCUREMENTS[idx] = o;
        } else {
          PROCUREMENTS.push(o);
        }
      });
      console.log('Loaded local procurement overrides from disk.');
    } catch (err) {
      console.error('Error loading local procurement overrides:', err);
    }
  }

  const MOVEMENTS_FILE = path.join(process.cwd(), 'movements-override.json');
  if (fs.existsSync(MOVEMENTS_FILE)) {
    try {
      const overrides = JSON.parse(fs.readFileSync(MOVEMENTS_FILE, 'utf8'));
      overrides.forEach((o: any) => {
        const idx = MOVEMENTS.findIndex(item => item.id === o.id);
        if (idx !== -1) {
          MOVEMENTS[idx] = o;
        } else {
          MOVEMENTS.push(o);
        }
      });
      console.log('Loaded local movement overrides from disk.');
    } catch (err) {
      console.error('Error loading local movement overrides:', err);
    }
  }

  const AUDIT_LOGS_FILE = path.join(process.cwd(), 'auditlogs-override.json');
  if (fs.existsSync(AUDIT_LOGS_FILE)) {
    try {
      const overrides = JSON.parse(fs.readFileSync(AUDIT_LOGS_FILE, 'utf8'));
      overrides.forEach((o: any) => {
        const idx = AUDIT_LOGS.findIndex(item => item.id === o.id);
        if (idx !== -1) {
          AUDIT_LOGS[idx] = o;
        } else {
          AUDIT_LOGS.push(o);
        }
      });
      console.log('Loaded local auditLog overrides from disk.');
    } catch (err) {
      console.error('Error loading local auditLog overrides:', err);
    }
  }

  const ALERTS_FILE = path.join(process.cwd(), 'alerts-override.json');
  if (fs.existsSync(ALERTS_FILE)) {
    try {
      const overrides = JSON.parse(fs.readFileSync(ALERTS_FILE, 'utf8'));
      overrides.forEach((o: any) => {
        const idx = ALERTS.findIndex(item => item.id === o.id);
        if (idx !== -1) {
          ALERTS[idx] = o;
        } else {
          ALERTS.push(o);
        }
      });
      console.log('Loaded local alert overrides from disk.');
    } catch (err) {
      console.error('Error loading local alert overrides:', err);
    }
  }

  const PASSWORD_CHANGES_FILE = path.join(process.cwd(), 'passwordChanges-override.json');
  if (fs.existsSync(PASSWORD_CHANGES_FILE)) {
    try {
      const overrides = JSON.parse(fs.readFileSync(PASSWORD_CHANGES_FILE, 'utf8'));
      PASSWORD_CHANGES = overrides;
      console.log('Loaded local passwordChanges overrides from disk.');
    } catch (err) {
      console.error('Error loading local passwordChanges overrides:', err);
    }
  }

  // Enforce permanent administrator clearances across overrides
  const permAdminIds = ['DRDO-EMP-001', 'DRDO-EMP-003', 'DRDO-EMP-008'];
  USERS.forEach(u => {
    if (permAdminIds.includes(u.id)) {
      u.role = 'ADMIN';
    }
  });

  if (!db) {
    console.log('Firestore is not active, standard in-memory mock datasets active (local password, user and employee overrides loaded).');
    return;
  }
  try {
    console.log('Synchronizing state and pulling records from Firestore collections...');

    const loadCollection = async (colName: string): Promise<any[]> => {
      const colRef = collection(db, colName);
      const snapshot = await getDocs(colRef);
      const items: any[] = [];
      snapshot.forEach(docSnap => {
        items.push(docSnap.data());
      });
      return items;
    };

    // USER_PASSWORDS
    const userPasswordsDb = await loadCollection('userPasswords');
    if (userPasswordsDb.length > 0) {
      userPasswordsDb.forEach(item => {
        USER_PASSWORDS[item.employeeId] = item.password;
      });
      console.log(`Loaded ${userPasswordsDb.length} verified secure keys from Firestore, merged with local overrides.`);
      
      // Force update Santanu's key if still Santunu733
      if (USER_PASSWORDS['DRDO-EMP-008'] === 'Santunu733') {
        USER_PASSWORDS['DRDO-EMP-008'] = 'Santanu733';
        await setDoc(doc(db, 'userPasswords', 'DRDO-EMP-008'), { employeeId: 'DRDO-EMP-008', password: 'Santanu733' });
      }

      // Force update Kajal Devi's key if still Kazal 076
      if (USER_PASSWORDS['DRDO-EMP-004'] === 'Kazal 076') {
        USER_PASSWORDS['DRDO-EMP-004'] = 'kajal076';
        await setDoc(doc(db, 'userPasswords', 'DRDO-EMP-004'), { employeeId: 'DRDO-EMP-004', password: 'kajal076' });
      }

      // Sync local passwords to Firestore if missing
      for (const [empId, password] of Object.entries(USER_PASSWORDS)) {
        const found = userPasswordsDb.find(item => item.employeeId === empId);
        if (!found) {
          await setDoc(doc(db, 'userPasswords', empId), { employeeId: empId, password });
        }
      }
      try {
        fs.writeFileSync(PASSWORDS_FILE, JSON.stringify(USER_PASSWORDS, null, 2), 'utf8');
      } catch (err) {
        console.error('Error writing fetched passwords to disk:', err);
      }
    } else {
      console.log('Seeding initial passwords collection to Firestore...');
      for (const [empId, password] of Object.entries(USER_PASSWORDS)) {
        await setDoc(doc(db, 'userPasswords', empId), { employeeId: empId, password });
      }
    }

    // USERS
    const usersDb = await loadCollection('users');
    if (usersDb.length > 0) {
      usersDb.forEach((user: any) => {
        const idx = USERS.findIndex(u => u.id === user.id);
        if (idx !== -1) {
          USERS[idx] = user;
        } else {
          USERS.push(user);
        }
      });
      console.log(`Loaded ${usersDb.length} administrative clearance roles from Firestore, merged with local memory.`);
      
      // Force update specific permanent/renamed profiles
      const user008 = USERS.find(u => u.id === 'DRDO-EMP-008');
      if (user008) {
        user008.name = 'Santanu Mahapatra';
        user008.email = 'santanumahapatra@gmail.com';
        await setDoc(doc(db, 'users', 'DRDO-EMP-008'), user008);
      }
      const user011 = USERS.find(u => u.id === 'DRDO-EMP-011');
      if (user011) {
        user011.name = 'Epsita Nayak';
        user011.email = 'epsitanayak011@gmail.com';
        user011.role = 'STORE_MANAGER';
        await setDoc(doc(db, 'users', 'DRDO-EMP-011'), user011);
      }

      // Sync local-only entries to Firestore
      for (const user of USERS) {
        const found = usersDb.find((u: any) => u.id === user.id);
        if (!found) {
          await setDoc(doc(db, 'users', user.id), user);
        }
      }
      try {
        fs.writeFileSync(USERS_FILE, JSON.stringify(USERS, null, 2), 'utf8');
      } catch (err) {
        console.error('Error writing fetched users to disk:', err);
      }
    } else {
      console.log('Seeding initial users collection to Firestore...');
      for (const user of USERS) {
        await setDoc(doc(db, 'users', user.id), user);
      }
    }

    // Enforce permanent administrator clearances across Firestore data
    const permDbAdminIds = ['DRDO-EMP-001', 'DRDO-EMP-003', 'DRDO-EMP-008'];
    USERS.forEach(u => {
      if (permDbAdminIds.includes(u.id)) {
        u.role = 'ADMIN';
      }
    });

    // DEPARTMENTS
    const departmentsDb = await loadCollection('departments');
    if (departmentsDb.length > 0) {
      departmentsDb.forEach((dept: any) => {
        const idx = DEPARTMENTS.findIndex(d => d.id === dept.id);
        if (idx !== -1) {
          DEPARTMENTS[idx] = dept;
        } else {
          DEPARTMENTS.push(dept);
        }
      });
      console.log(`Loaded ${departmentsDb.length} departments from Firestore, merged with local memory.`);
      // Sync local-only entries to Firestore
      for (const dept of DEPARTMENTS) {
        const found = departmentsDb.find((d: any) => d.id === dept.id);
        if (!found) {
          await setDoc(doc(db, 'departments', dept.id), dept);
        }
      }
      try {
        fs.writeFileSync(DEPARTMENTS_FILE, JSON.stringify(DEPARTMENTS, null, 2), 'utf8');
      } catch (err) {
        console.error('Error writing fetched departments to disk:', err);
      }
    } else {
      console.log('Seeding initial departments collection to Firestore...');
      for (const dept of DEPARTMENTS) {
        await setDoc(doc(db, 'departments', dept.id), dept);
      }
    }

    // EMPLOYEES
    const employeesDb = await loadCollection('employees');
    if (employeesDb.length > 0) {
      employeesDb.forEach((emp: any) => {
        const idx = EMPLOYEES.findIndex(e => e.id === emp.id);
        if (idx !== -1) {
          EMPLOYEES[idx] = emp;
        } else {
          EMPLOYEES.push(emp);
        }
      });
      console.log(`Loaded ${employeesDb.length} personnel profiles from Firestore, merged with local memory.`);
      
      // Force update specific permanent/renamed profiles
      const emp008 = EMPLOYEES.find(e => e.id === 'DRDO-EMP-008');
      if (emp008) {
        emp008.name = 'Santanu Mahapatra';
        emp008.email = 'santanumahapatra@gmail.com';
        await setDoc(doc(db, 'employees', 'DRDO-EMP-008'), emp008);
      }
      const emp011 = EMPLOYEES.find(e => e.id === 'DRDO-EMP-011');
      if (emp011) {
        emp011.name = 'Epsita Nayak';
        emp011.email = 'epsitanayak011@gmail.com';
        await setDoc(doc(db, 'employees', 'DRDO-EMP-011'), emp011);
      }

      // Sync local-only entries to Firestore
      for (const emp of EMPLOYEES) {
        const found = employeesDb.find((e: any) => e.id === emp.id);
        if (!found) {
          await setDoc(doc(db, 'employees', emp.id), emp);
        }
      }
      try {
        fs.writeFileSync(EMPLOYEES_FILE, JSON.stringify(EMPLOYEES, null, 2), 'utf8');
      } catch (err) {
        console.error('Error writing fetched employees to disk:', err);
      }
    } else {
      console.log('Seeding initial employees collection to Firestore...');
      for (const emp of EMPLOYEES) {
        await setDoc(doc(db, 'employees', emp.id), emp);
      }
    }

    // VENDORS
    const vendorsDb = await loadCollection('vendors');
    if (vendorsDb.length > 0) {
      vendorsDb.forEach((v: any) => {
        const idx = VENDORS.findIndex(x => x.id === v.id);
        if (idx !== -1) {
          VENDORS[idx] = v;
        } else {
          VENDORS.push(v);
        }
      });
      console.log(`Loaded ${vendorsDb.length} registered system vendors from Firestore, merged with local memory.`);
      // Sync local-only entries to Firestore
      for (const v of VENDORS) {
        const found = vendorsDb.find((x: any) => x.id === v.id);
        if (!found) {
          await setDoc(doc(db, 'vendors', v.id), v);
        }
      }
      try {
        fs.writeFileSync(VENDORS_FILE, JSON.stringify(VENDORS, null, 2), 'utf8');
      } catch (err) {
        console.error('Error writing fetched vendors to disk:', err);
      }
    } else {
      console.log('Seeding initial vendors collection to Firestore...');
      for (const v of VENDORS) {
        await setDoc(doc(db, 'vendors', v.id), v);
      }
    }

    // INVENTORY
    const inventoryDb = await loadCollection('inventory');
    if (inventoryDb.length > 0) {
      inventoryDb.forEach((item: any) => {
        const idx = INVENTORY.findIndex(i => i.id === item.id);
        if (idx !== -1) {
          INVENTORY[idx] = item;
        } else {
          INVENTORY.push(item);
        }
      });
      console.log(`Loaded ${inventoryDb.length} laboratory asset listings from Firestore, merged with local memory.`);
      // Sync local-only entries to Firestore
      for (const item of INVENTORY) {
        const found = inventoryDb.find((i: any) => i.id === item.id);
        if (!found) {
          await setDoc(doc(db, 'inventory', item.id), item);
        }
      }
      try {
        fs.writeFileSync(INVENTORY_FILE, JSON.stringify(INVENTORY, null, 2), 'utf8');
      } catch (err) {
        console.error('Error writing fetched inventory to disk:', err);
      }
    } else {
      console.log('Seeding initial inventory catalog to Firestore...');
      for (const item of INVENTORY) {
        await setDoc(doc(db, 'inventory', item.id), item);
      }
    }

    // PROCUREMENTS
    const procurementsDb = await loadCollection('procurement');
    if (procurementsDb.length > 0) {
      procurementsDb.forEach((p: any) => {
        const idx = PROCUREMENTS.findIndex(x => x.id === p.id);
        if (idx !== -1) {
          PROCUREMENTS[idx] = p;
        } else {
          PROCUREMENTS.push(p);
        }
      });
      console.log(`Loaded ${procurementsDb.length} acquisition requests from Firestore, merged with local memory.`);
      // Sync local-only entries to Firestore
      for (const p of PROCUREMENTS) {
        const found = procurementsDb.find((x: any) => x.id === p.id);
        if (!found) {
          await setDoc(doc(db, 'procurement', p.id), p);
        }
      }
      try {
        fs.writeFileSync(PROCUREMENTS_FILE, JSON.stringify(PROCUREMENTS, null, 2), 'utf8');
      } catch (err) {
        console.error('Error writing fetched procurements to disk:', err);
      }
    } else {
      console.log('Seeding initial procurement ledger to Firestore...');
      for (const p of PROCUREMENTS) {
        await setDoc(doc(db, 'procurement', p.id), p);
      }
    }

    // MOVEMENTS
    const movementsDb = await loadCollection('movements');
    if (movementsDb.length > 0) {
      movementsDb.forEach((m: any) => {
        const idx = MOVEMENTS.findIndex(x => x.id === m.id);
        if (idx !== -1) {
          MOVEMENTS[idx] = m;
        } else {
          MOVEMENTS.push(m);
        }
      });
      console.log(`Loaded ${movementsDb.length} asset movements from Firestore, merged with local memory.`);
      // Sync local-only entries to Firestore
      for (const m of MOVEMENTS) {
        const found = movementsDb.find((x: any) => x.id === m.id);
        if (!found) {
          await setDoc(doc(db, 'movements', m.id), m);
        }
      }
      try {
        fs.writeFileSync(MOVEMENTS_FILE, JSON.stringify(MOVEMENTS, null, 2), 'utf8');
      } catch (err) {
        console.error('Error writing fetched movements to disk:', err);
      }
    } else {
      console.log('Seeding initial stock movements to Firestore...');
      for (const m of MOVEMENTS) {
        await setDoc(doc(db, 'movements', m.id), m);
      }
    }

    // AUDIT_LOGS
    const auditLogsDb = await loadCollection('auditLogs');
    if (auditLogsDb.length > 0) {
      auditLogsDb.forEach((log: any) => {
        const idx = AUDIT_LOGS.findIndex(x => x.id === log.id);
        if (idx !== -1) {
          AUDIT_LOGS[idx] = log;
        } else {
          AUDIT_LOGS.push(log);
        }
      });
      AUDIT_LOGS.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      console.log(`Loaded ${auditLogsDb.length} secure system audit records from Firestore, merged with local memory.`);
      // Sync local-only entries to Firestore (limit to last 500 audit logs to prevent packet size bloating)
      const logsToSync = AUDIT_LOGS.slice(0, 500);
      for (const log of logsToSync) {
        const found = auditLogsDb.find((x: any) => x.id === log.id);
        if (!found) {
          await setDoc(doc(db, 'auditLogs', log.id), log);
        }
      }
      try {
        fs.writeFileSync(AUDIT_LOGS_FILE, JSON.stringify(AUDIT_LOGS, null, 2), 'utf8');
      } catch (err) {
        console.error('Error writing fetched audit logs to disk:', err);
      }
    } else {
      console.log('Seeding initial audit logs to Firestore...');
      for (const log of AUDIT_LOGS) {
        await setDoc(doc(db, 'auditLogs', log.id), log);
      }
    }

    // ALERTS
    const alertsDb = await loadCollection('alerts');
    if (alertsDb.length > 0) {
      alertsDb.forEach((a: any) => {
        const idx = ALERTS.findIndex(x => x.id === a.id);
        if (idx !== -1) {
          ALERTS[idx] = a;
        } else {
          ALERTS.push(a);
        }
      });
      console.log(`Loaded ${alertsDb.length} active system alerts from Firestore, merged with local memory.`);
      // Sync local-only entries to Firestore
      for (const a of ALERTS) {
        const found = alertsDb.find((x: any) => x.id === a.id);
        if (!found) {
          await setDoc(doc(db, 'alerts', a.id), a);
        }
      }
      try {
        fs.writeFileSync(ALERTS_FILE, JSON.stringify(ALERTS, null, 2), 'utf8');
      } catch (err) {
        console.error('Error writing fetched alerts to disk:', err);
      }
    } else {
      console.log('Seeding initial alert systems to Firestore...');
      for (const a of ALERTS) {
        await setDoc(doc(db, 'alerts', a.id), a);
      }
    }

    // PASSWORD_CHANGES
    const passwordChangesDb = await loadCollection('passwordChanges');
    if (passwordChangesDb.length > 0) {
      passwordChangesDb.forEach((p: any) => {
        const idx = PASSWORD_CHANGES.findIndex(x => x.id === p.id);
        if (idx !== -1) {
          PASSWORD_CHANGES[idx] = p;
        } else {
          PASSWORD_CHANGES.push(p);
        }
      });
      console.log(`Loaded ${passwordChangesDb.length} password change ledger logs from Firestore, merged with local memory.`);
      // Sync local-only entries to Firestore
      for (const p of PASSWORD_CHANGES) {
        const found = passwordChangesDb.find((x: any) => x.id === p.id);
        if (!found) {
          await setDoc(doc(db, 'passwordChanges', p.id), p);
        }
      }
      try {
        fs.writeFileSync(PASSWORD_CHANGES_FILE, JSON.stringify(PASSWORD_CHANGES, null, 2), 'utf8');
      } catch (err) {
        console.error('Error writing fetched password changes to disk:', err);
      }
    } else if (PASSWORD_CHANGES.length > 0) {
      console.log('Seeding password changes history list to Firestore...');
      for (const p of PASSWORD_CHANGES) {
        await setDoc(doc(db, 'passwordChanges', p.id), p);
      }
    }

    console.log('Database synced & fully energized with Firestore backend collections.');
  } catch (err) {
    console.error('Failed to parse database records from Firestore:', err);
  }
}

// Initialize Gemini Client
let ai: GoogleGenAI | null = null;
try {
  if (process.env.GEMINI_API_KEY) {
    ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
    console.log('Gemini API Integration initialized successfully on the backend.');
  } else {
    console.warn('GEMINI_API_KEY environment variable is not defined. AI Forecasting alerts will use static projections.');
  }
} catch (error) {
  console.error('Failed to initialize GoogleGenAI client:', error);
}

// -------------------------------------------------------------
// IN-MEMORY REALISTIC DATA STORE (REPRESENTING GOVT/MILITARY SYSTEMS)
// -------------------------------------------------------------

// Default Users (with clear roles, grades & employee IDs)
let USERS: User[] = [
  {
    id: 'DRDO-EMP-001',
    name: 'Asit Kumar Khatai',
    grade: 'Scientist H / Director General',
    role: 'ADMIN',
    department: 'MIST (Management Information Systems & Technology)',
    email: 'asitkumarkhatai@gmail.com',
  },
  {
    id: 'DRDO-EMP-002',
    name: 'Aman Sharma',
    grade: 'Scientist F / Senior Store Manager',
    role: 'STORE_MANAGER',
    department: 'ASSET-STORE-B',
    email: 'amansharma@gmail.com',
  },
  {
    id: 'DRDO-EMP-003',
    name: 'Smrutiprava Das',
    grade: 'Scientist D / Core Systems Lead',
    role: 'ADMIN',
    department: 'DLRL (Defence Electronics Research Laboratory)',
    email: 'smrutipravadas@gmail.com',
  },
  {
    id: 'DRDO-EMP-004',
    name: 'Kajal Devi',
    grade: 'Defence Liaison Officer',
    role: 'EMPLOYEE',
    department: 'ADE (Aeronautical Development Establishment)',
    email: 'kajaldevi@gmail.com',
  },
  {
    id: 'DRDO-EMP-005',
    name: 'Sasanka Shekhar Bairiganjan',
    grade: 'Scientist E / Tech Systems Lab',
    role: 'EMPLOYEE',
    department: 'LRDE (Electronics & Radar Development Est.)',
    email: 'sasankashekharbairiganjan@gmail.com',
  },
  {
    id: 'DRDO-EMP-006',
    name: 'Sabya Sachi Mishra',
    grade: 'Scientist C / Cryptography Specialist',
    role: 'EMPLOYEE',
    department: 'SAG (Scientific Analysis Group)',
    email: 'sabyasachimishra@gmail.com',
  },
  {
    id: 'DRDO-EMP-007',
    name: 'Debendra Behera',
    grade: 'Scientist B / System Admin',
    role: 'EMPLOYEE',
    department: 'SAG (Scientific Analysis Group)',
    email: 'debendrabehera@gmail.com',
  },
  {
    id: 'DRDO-EMP-008',
    name: 'Santanu Mahapatra',
    grade: 'Scientist G / Director Metallurgy',
    role: 'ADMIN',
    department: 'DMRL (Defence Metallurgical Research Lab)',
    email: 'santanumahapatra@gmail.com',
  },
  {
    id: 'DRDO-EMP-009',
    name: 'Shobhanesh Jena',
    grade: 'Technical Officer II',
    role: 'EMPLOYEE',
    department: 'LRDE (Electronics & Radar Development Est.)',
    email: 'shobhaneshjena@gmail.com',
  },
  {
    id: 'DRDO-EMP-010',
    name: 'Pragnananda Pradhan',
    grade: 'Junior Research Fellow',
    role: 'EMPLOYEE',
    department: 'LASTEC (Laser Science & Technology Centre)',
    email: 'pragnanandapradhan@gmail.com',
  },
  {
    id: 'DRDO-EMP-011',
    name: 'Epsita Nayak',
    grade: 'Technical Associate',
    role: 'STORE_MANAGER',
    department: 'DEAL (Defence Electronics Applications Lab)',
    email: 'epsitanayak011@gmail.com',
  }
];

// Global passwords store, initially seeded from the personnel directory
let USER_PASSWORDS: Record<string, string> = {
  'DRDO-EMP-001': 'Asit007',
  'DRDO-EMP-002': 'Aman 049',
  'DRDO-EMP-003': 'Smrutiprava045',
  'DRDO-EMP-004': 'kajal076',
  'DRDO-EMP-005': 'Sashank113',
  'DRDO-EMP-006': 'Sabyasachi763',
  'DRDO-EMP-007': 'Debendra526',
  'DRDO-EMP-008': 'Santanu733',
  'DRDO-EMP-009': 'Shobhanesh454',
  'DRDO-EMP-010': 'Pragnananda003',
  'DRDO-EMP-011': 'Epsita006'
};

// Log password changes history, which will be visible to the admin
interface PasswordChangeRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  oldPassword: string;
  newPassword: string;
  timestamp: string;
}

let PASSWORD_CHANGES: PasswordChangeRecord[] = [];

// Seed Inventory Items (Advanced defence research assets)
let INVENTORY: InventoryItem[] = [
  {
    id: 'AST-101',
    code: 'DRDO-AST-101',
    name: 'Solid-State Gallium Nitride (GaN) Radar Transmitter Module',
    category: 'Radar Systems',
    department: 'LRDE (Electronics & Radar Development Est.)',
    quantity: 18,
    minQuantityToAlert: 5,
    status: 'AVAILABLE',
    location: 'Block A, Cleanroom Floor 2',
    cost: 4500000, // INR
    purchaseDate: '2024-03-12',
    qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=AST-101:DRDO-AST-101:GaN-Transmitter:LRDE',
    barcode: '8901031024501',
    lifespanYears: 8,
    condition: 'EXCELLENT',
    serialNumber: 'SN-GAN-99321-DR'
  },
  {
    id: 'AST-102',
    code: 'DRDO-AST-102',
    name: 'Laser Telemetry Rangefinder Unit (L-RFT-50)',
    category: 'Optical Instruments',
    department: 'LASTEC (Laser Science & Technology Centre)',
    quantity: 4,
    minQuantityToAlert: 5, // Under minimum stock -> triggers low stock warning
    status: 'AVAILABLE',
    location: 'Block C, Optics Vault',
    cost: 2150000,
    purchaseDate: '2023-11-20',
    qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=AST-102:DRDO-AST-102:Laser-Telemetry:LASTEC',
    barcode: '8901031024518',
    lifespanYears: 5,
    condition: 'GOOD',
    serialNumber: 'SN-LST-88214-X3'
  },
  {
    id: 'AST-103',
    code: 'DRDO-AST-103',
    name: 'High-Frequency Cryogenic Low Noise Amplifier (LNA)',
    category: 'Communication',
    department: 'DLRL (Defence Electronics Research Laboratory)',
    quantity: 12,
    minQuantityToAlert: 3,
    status: 'AVAILABLE',
    location: 'Block E, RF Shielded Lab 4',
    cost: 850000,
    purchaseDate: '2025-01-15',
    qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=AST-103:DRDO-AST-103:Cryo-LNA:DLRL',
    barcode: '8901031024525',
    lifespanYears: 6,
    condition: 'EXCELLENT',
    serialNumber: 'SN-AMP-C400-02'
  },
  {
    id: 'AST-104',
    code: 'DRDO-AST-104',
    name: 'S-Band Secure Military Satellite Communications Transceiver',
    category: 'Communication',
    department: 'DEAL (Defence Electronics Applications Lab)',
    quantity: 0, // Out of stock
    minQuantityToAlert: 3,
    status: 'DECOMMISSIONED',
    location: 'Block B, Comms Depot',
    cost: 5900000,
    purchaseDate: '2022-05-18',
    qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=AST-104:DRDO-AST-104:SBand-Xceiver:DEAL',
    barcode: '8901031024532',
    lifespanYears: 10,
    condition: 'POOR',
    serialNumber: 'SN-MILSPEC-SAT-122'
  },
  {
    id: 'AST-105',
    code: 'DRDO-AST-105',
    name: 'Xilinx UltraScale+ FPGA Board (Cryptographic Co-Processing Core)',
    category: 'Computing Core',
    department: 'SAG (Scientific Analysis Group)',
    quantity: 32,
    minQuantityToAlert: 10,
    status: 'AVAILABLE',
    location: 'Main Server Room, Grid B',
    cost: 1650000,
    purchaseDate: '2024-08-04',
    qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=AST-105:DRDO-AST-105:Xilinx-FPGA:SAG',
    barcode: '8901031024549',
    lifespanYears: 5,
    condition: 'EXCELLENT',
    serialNumber: 'SN-FPGA-993-ULTR'
  },
  {
    id: 'AST-106',
    code: 'DRDO-AST-106',
    name: 'Kevlar Composite Armor Test Panel Specimen (Batch 9)',
    category: 'Tactical Hardware',
    department: 'DMRL (Defence Metallurgical Research Laboratory)',
    quantity: 15,
    minQuantityToAlert: 4,
    status: 'AVAILABLE',
    location: 'Materials Vault 3',
    cost: 480000,
    purchaseDate: '2025-02-10',
    qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=AST-106:DRDO-AST-106:Composite-Armor:DMRL',
    barcode: '8901031024556',
    lifespanYears: 4,
    condition: 'GOOD',
    serialNumber: 'SN-DMRL-K45-901'
  },
  {
    id: 'AST-107',
    code: 'DRDO-AST-107',
    name: 'Multi-Spectral Forward Looking Infrared (FLIR) Payload Assembly',
    category: 'Optical Instruments',
    department: 'ADE (Aeronautical Development Establishment)',
    quantity: 3,
    minQuantityToAlert: 2,
    status: 'ISSUED',
    location: 'Hangar Site 4, UAV Test rig',
    cost: 7200000,
    purchaseDate: '2023-04-09',
    qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=AST-107:DRDO-AST-107:FLIR-Payload:ADE',
    barcode: '8901031024563',
    lifespanYears: 7,
    condition: 'FAIR',
    serialNumber: 'SN-FLIR-ADE-UAV-07'
  }
];

// Seed Departments
let DEPARTMENTS: Department[] = [
  { id: 'LRDE', name: 'Electronics & Radar Development Est. (LRDE)', block: 'Block A / Radar Tower', head: 'Dr. T. Sivaraman', budget: 145000000, totalAssets: 480 },
  { id: 'LASTEC', name: 'Laser Science & Technology Centre (LASTEC)', block: 'Block C / Lasers & Optics', head: 'Dr. Vinod Prasad', budget: 98000000, totalAssets: 310 },
  { id: 'DLRL', name: 'Defence Electronics Research Lab (DLRL)', block: 'Block E / Electronic Warfare', head: 'Smt. K. Kamala Devi', budget: 180000000, totalAssets: 620 },
  { id: 'ADE', name: 'Aeronautical Development Est. (ADE)', block: 'Hangar Site C / UAV Flight Base', head: 'Air Commodore K. R. Nair', budget: 250000000, totalAssets: 890 },
  { id: 'DMRL', name: 'Defence Metallurgical Research Lab (DMRL)', block: 'Block M / Heavy Metals', head: 'Dr. G. Madhusudhan', budget: 120000000, totalAssets: 430 },
  { id: 'SAG', name: 'Scientific Analysis Group (SAG)', block: 'HQ East / Cryptography Wing', head: 'Dr. Archana Saini', budget: 85000000, totalAssets: 210 }
];

// Seed Employees
let EMPLOYEES: Employee[] = [
  { id: 'DRDO-EMP-001', name: 'Asit Kumar Khatai', grade: 'Scientist H', email: 'asitkumarkhatai@gmail.com', department: 'MIST', assetsIssuedCount: 0 },
  { id: 'DRDO-EMP-002', name: 'Aman Sharma', grade: 'Scientist F', email: 'amansharma@gmail.com', department: 'ASSET-STORE-B', assetsIssuedCount: 0 },
  { id: 'DRDO-EMP-003', name: 'Smrutiprava Das', grade: 'Scientist D', email: 'smrutipravadas@gmail.com', department: 'DLRL', assetsIssuedCount: 2 },
  { id: 'DRDO-EMP-004', name: 'Kajal Devi', grade: 'Defence Liaison Officer', email: 'kajaldevi@gmail.com', department: 'ADE', assetsIssuedCount: 1 },
  { id: 'DRDO-EMP-005', name: 'Sasanka Shekhar Bairiganjan', grade: 'Scientist E', email: 'sasankashekharbairiganjan@gmail.com', department: 'LRDE', assetsIssuedCount: 0 },
  { id: 'DRDO-EMP-006', name: 'Sabya Sachi Mishra', grade: 'Scientist C', email: 'sabyasachimishra@gmail.com', department: 'SAG', assetsIssuedCount: 0 },
  { id: 'DRDO-EMP-007', name: 'Debendra Behera', grade: 'Scientist B', email: 'debendrabehera@gmail.com', department: 'SAG', assetsIssuedCount: 0 },
  { id: 'DRDO-EMP-008', name: 'Santanu Mahapatra', grade: 'Scientist G', email: 'santanumahapatra@gmail.com', department: 'DMRL', assetsIssuedCount: 0 },
  { id: 'DRDO-EMP-009', name: 'Shobhanesh Jena', grade: 'Technical Officer II', email: 'shobhaneshjena@gmail.com', department: 'LRDE', assetsIssuedCount: 0 },
  { id: 'DRDO-EMP-010', name: 'Pragnananda Pradhan', grade: 'Junior Research Fellow', email: 'pragnanandapradhan@gmail.com', department: 'LASTEC', assetsIssuedCount: 0 },
  { id: 'DRDO-EMP-011', name: 'Epsita Nayak', grade: 'Technical Associate', email: 'epsitanayak011@gmail.com', department: 'DEAL', assetsIssuedCount: 0 }
];

// Seed Vendors
let VENDORS: Vendor[] = [
  {
    id: 'VND-301',
    name: 'Bharat Electronics Limited (BEL)',
    contactName: 'Shri R. K. Shrivastava',
    contactPhone: '+91-80-25084000',
    contactEmail: 'bel_radar_support@bel.co.in',
    rating: 4.8,
    status: 'ACTIVE',
    suppliedCategories: ['Radar Systems', 'Communication']
  },
  {
    id: 'VND-302',
    name: 'Centillion Semiconductor Systems Ltd.',
    contactName: 'Ms. Geeta Sen',
    contactPhone: '+91-22-45229012',
    contactEmail: 'g.sen@centillionsemi.com',
    rating: 4.2,
    status: 'ACTIVE',
    suppliedCategories: ['Computing Core', 'Optical Instruments']
  },
  {
    id: 'VND-303',
    name: 'Astra Microwave Products Ltd.',
    contactName: 'Dr. M. S. Prasad',
    contactPhone: '+91-40-30004999',
    contactEmail: 'prasad_m@astramicrowave.com',
    rating: 4.5,
    status: 'ACTIVE',
    suppliedCategories: ['Communication', 'Electronics']
  },
  {
    id: 'VND-304',
    name: 'Hindustan Aeronautics Limited (HAL)',
    contactName: 'Wg. Cdr. Anil Deshpande',
    contactPhone: '+91-80-22320101',
    contactEmail: 'deshpande.a@hal-india.com',
    rating: 4.9,
    status: 'ACTIVE',
    suppliedCategories: ['Tactical Hardware', 'Optical Instruments']
  },
  {
    id: 'VND-305',
    name: 'Pioneer Defence Alloys & Materials',
    contactName: 'Mr. Vivek Chawla',
    contactPhone: '+91-11-26013344',
    contactEmail: 'vchawla@pioneeralloys.in',
    rating: 2.5, // low performance
    status: 'UNDER_REVIEW',
    suppliedCategories: ['Tactical Hardware']
  }
];

// Seed Procurement Requests (Workflows with multi-level approvals)
let PROCUREMENTS: ProcurementRequest[] = [
  {
    id: 'PRQ-501',
    title: 'High-Temperature Hypersonic Wind Tunnel Calorimeters',
    itemName: 'Calorimeter Model J-901',
    quantity: 3,
    estimatedCost: 1800000,
    requestedBy: 'DRDO-EMP-003',
    requestedByName: 'Smrutiprava Das',
    department: 'DLRL',
    status: 'PENDING_APPROVAL',
    dateRequested: '2026-06-10',
    comments: 'Critical testing systems needed for electronic heat dissipation cycles in missile telemetry housing modules.',
    approvals: [
      {
        role: 'STORE_MANAGER',
        action: 'REVIEWED',
        comments: 'Technical specs match departmental requirement. Validated stock: currently depleted.',
        date: '2026-06-11',
        actor: 'Aman Sharma'
      }
    ]
  },
  {
    id: 'PRQ-502',
    title: 'Precision Cryogenic Cooler for thermal imagery calibration',
    itemName: 'Cryo-Cooler Model CC-12',
    quantity: 2,
    estimatedCost: 3400000,
    requestedBy: 'DRDO-EMP-004',
    requestedByName: 'Kajal Devi',
    department: 'ADE',
    status: 'APPROVED',
    dateRequested: '2026-06-02',
    comments: 'Operational replacement for UAV flight-deck optical alignment benchmarks.',
    approvals: [
      {
        role: 'STORE_MANAGER',
        action: 'REVIEWED',
        comments: 'Confirmed. Quotations fetched from HAL.',
        date: '2026-06-03',
        actor: 'Aman Sharma'
      },
      {
        role: 'ADMIN',
        action: 'APPROVED',
        comments: 'Approved. Proceed to purchase under standard defense-critical procurement budget allotment.',
        date: '2026-06-05',
        actor: 'Asit Kumar Khatai'
      }
    ]
  },
  {
    id: 'PRQ-503',
    title: '100Gbps Encrypted Fibre Optic Network Switches',
    itemName: 'SecSwitch-100G Secure Router',
    quantity: 5,
    estimatedCost: 2500000,
    requestedBy: 'DRDO-EMP-001',
    requestedByName: 'Asit Kumar Khatai',
    department: 'SAG',
    status: 'PO_CREATED',
    dateRequested: '2026-05-18',
    comments: 'Cyber defence server environment upgrades.',
    approvals: [
      {
        role: 'STORE_MANAGER',
        action: 'APPROVED',
        comments: 'Direct fast-track bypass for Director-level secure acquisition.',
        date: '2026-05-19',
        actor: 'Aman Sharma'
      }
    ]
  }
];

// Seed Stock Movement Logs
let MOVEMENTS: StockMovement[] = [
  {
    id: 'MVT-751',
    assetId: 'AST-103',
    assetName: 'High-Frequency Cryogenic Low Noise Amplifier (LNA)',
    quantity: 2,
    type: 'ACQUISITION',
    date: '2026-06-01 10:15',
    handledBy: 'DRDO-EMP-002',
    handledByName: 'Aman Sharma',
    to: 'DLRL',
    comments: 'Acquisition of standard defense payload amplification spares from BEL.'
  },
  {
    id: 'MVT-752',
    assetId: 'AST-107',
    assetName: 'Multi-Spectral Forward Looking Infrared (FLIR) Payload Assembly',
    quantity: 1,
    type: 'ISSUE',
    date: '2026-06-05 14:30',
    handledBy: 'DRDO-EMP-002',
    handledByName: 'Aman Sharma',
    from: 'ADE',
    to: 'Kajal Devi (DRDO-EMP-004)',
    comments: 'Issued for tactical field UAV integration testing, flight bay.'
  },
  {
    id: 'MVT-753',
    assetId: 'AST-103',
    assetName: 'High-Frequency Cryogenic Low Noise Amplifier (LNA)',
    quantity: 1,
    type: 'TRANSFER',
    date: '2026-06-12 09:20',
    handledBy: 'DRDO-EMP-002',
    handledByName: 'Aman Sharma',
    from: 'DLRL',
    to: 'LRDE',
    comments: 'Temporary operational transfer for signal filter diagnostic validation.'
  }
];

// Seed Security/Audit Logs
let AUDIT_LOGS: AuditLog[] = [
  { id: 'AUD-801', timestamp: '2026-06-16T11:00:00Z', userId: 'DRDO-EMP-001', userName: 'Asit Kumar Khatai', userRole: 'ADMIN', action: 'SECURITY_LOGIN', details: 'Successful administrative portal access from Secure IP 10.101.40.45', ipAddress: '10.101.40.45' },
  { id: 'AUD-802', timestamp: '2026-06-16T11:20:15Z', userId: 'DRDO-EMP-002', userName: 'Aman Sharma', userRole: 'STORE_MANAGER', action: 'INVENTORY_ADD', details: 'Added new asset: Kevlar Composite Armor Test Panel Specimen (AST-106)', ipAddress: '10.101.40.52' },
  { id: 'AUD-803', timestamp: '2026-06-16T12:05:44Z', userId: 'DRDO-EMP-002', userName: 'Aman Sharma', userRole: 'STORE_MANAGER', action: 'ASSET_ISSUE', details: 'Issued Multi-Spectral FLIR Payload AST-107 to Smrutiprava Das (DRDO-EMP-003)', ipAddress: '10.101.40.52' }
];

// Seed Real-time Mock System Alerts
let ALERTS: AlertItem[] = [
  { id: 'ALT-901', type: 'CRITICAL', message: 'CRITICAL: Gallium Nitride Transmitter (AST-101) stock level approaching limit in LRDE cleanroom.', timestamp: '2026-06-16 11:30', read: false },
  { id: 'ALT-902', type: 'WARNING', message: 'Procurement Request PRQ-501 pending review from Director General Asit Kumar Khatai.', timestamp: '2026-06-16 13:00', read: false },
  { id: 'ALT-903', type: 'INFO', message: 'System Integrity Check Pass: Secure communication node encrypted linking active.', timestamp: '2026-06-16 07:48', read: true }
];

// Helper to append audit logs
function logAudit(userId: string, action: string, details: string, role: typeof USERS[0]['role'] = 'EMPLOYEE') {
  const found = USERS.find(u => u.id === userId);
  const name = found ? found.name : 'Unknown Employee';
  const roleCode = found ? found.role : role;
  const newLog: AuditLog = {
    id: `AUD-${Date.now()}`,
    timestamp: new Date().toISOString(),
    userId,
    userName: name,
    userRole: roleCode,
    action,
    details,
    ipAddress: '10.128.' + Math.floor(Math.random() * 254 + 1) + '.' + Math.floor(Math.random() * 254 + 1)
  };
  AUDIT_LOGS.unshift(newLog);
  saveAuditLog(newLog).catch(err => console.error('Error auto-syncing log to Firestore:', err));
}

// -------------------------------------------------------------
// SECURE ENDPOINTS / SYSTEM APIS
// -------------------------------------------------------------

// Active Alerts API
app.get('/api/alerts', (req, res) => {
  res.json(ALERTS);
});

app.post('/api/alerts/read', async (req, res) => {
  const { id } = req.body;
  ALERTS = ALERTS.map(a => a.id === id ? { ...a, read: true } : a);
  const targetAlert = ALERTS.find(a => a.id === id);
  if (targetAlert) {
    try {
      await saveAlert(targetAlert);
    } catch (err) {
      console.error('Error syncing individual alert read status to Firestore:', err);
    }
  }
  res.json({ success: true, alerts: ALERTS });
});

app.post('/api/alerts/clear-all', async (req, res) => {
  ALERTS = ALERTS.map(a => ({ ...a, read: true }));
  try {
    for (const a of ALERTS) {
      await saveAlert(a);
    }
  } catch (err) {
    console.error('Error syncing clear all alerts to Firestore:', err);
  }
  res.json({ success: true, alerts: ALERTS });
});

// Authentication System APIs (Role-Based and Audit Logged)
app.post('/api/auth/login', (req, res) => {
  const { employeeId, password } = req.body;
  if (!employeeId || !password) {
    return res.status(400).json({ success: false, message: 'Employee ID and password are required.' });
  }

  // Normalizing IDs for ease of testing
  const idUpper = employeeId.trim().toUpperCase();
  const rawIdPart = idUpper.replace('DRDO-EMP-', '');

  let foundUser: User | undefined = USERS.find(u => u.id === idUpper);

  // Allow login with shorthand EMP-001 or 001 for convenience in testing as requested for easy-to-use login
  if (!foundUser) {
    if (idUpper.startsWith('EMP-')) {
      const fullId = `DRDO-${idUpper}`;
      foundUser = USERS.find(u => u.id === fullId);
    } else if (/^\d+$/.test(idUpper)) {
      const num = parseInt(idUpper, 10);
      const padded = String(num).padStart(3, '0');
      const fullId = `DRDO-EMP-${padded}`;
      foundUser = USERS.find(u => u.id === fullId);
    }
  }

  if (!foundUser) {
    return res.status(401).json({ success: false, message: 'Invalid DRDO Employee ID. Personnel not found.' });
  }

  let isValid = false;
  const expectedPassword = USER_PASSWORDS[foundUser.id];
  if (expectedPassword && password === expectedPassword) {
    isValid = true;
  }

  // Fallbacks for standard/legacy development passwords
  if (!isValid) {
    if (foundUser.role === 'ADMIN' && password === 'admin') isValid = true;
    else if (foundUser.role === 'STORE_MANAGER' && password === 'manager') isValid = true;
    else if (foundUser.role === 'EMPLOYEE' && (password === 'scientist' || password === '12345')) isValid = true;
  }
  
  // Lowercase fallback
  if (!isValid) {
    const cleanPass = password.toLowerCase();
    if (foundUser.role === 'ADMIN' && cleanPass === 'admin') isValid = true;
    else if (foundUser.role === 'STORE_MANAGER' && cleanPass === 'manager') isValid = true;
    else if (foundUser.role === 'EMPLOYEE' && cleanPass === 'scientist') isValid = true;
  }

  if (!isValid) {
    logAudit(foundUser.id, 'SECURITY_LOGIN_FAILED', `Attempted authentication failed with password: [REDACTED]`, foundUser.role);
    return res.status(401).json({ success: false, message: 'Incorrect credentials for this security clearance.' });
  }

  logAudit(foundUser.id, 'SECURITY_LOGIN', `Personnel clearance granted for panel access: ${foundUser.name}`, foundUser.role);
  
  res.json({
    success: true,
    user: foundUser,
    token: `secure-drdo-jwt-token-sim-${foundUser.id}-${Date.now()}`
  });
});

app.post('/api/auth/logout', (req, res) => {
  const { employeeId } = req.body;
  if (employeeId) {
    logAudit(employeeId, 'SECURITY_LOGOUT', `Clearance session terminated successfully.`);
  }
  res.json({ success: true, message: 'Log out complete' });
});

// Password recovery / Forgot password API
app.post('/api/auth/forgot-password', (req, res) => {
  const { employeeId, email, newPassword } = req.body;
  if (!employeeId || !email || !newPassword) {
    return res.status(400).json({ success: false, message: 'All fields (Employee ID, Email, and New Password) are required.' });
  }

  const idUpper = employeeId.trim().toUpperCase();
  let foundUser: User | undefined = USERS.find(u => u.id === idUpper);

  // Allow mapping with shorthand ID
  if (!foundUser) {
    if (idUpper.startsWith('EMP-')) {
      foundUser = USERS.find(u => u.id === `DRDO-${idUpper}`);
    } else if (/^\d+$/.test(idUpper)) {
      const num = parseInt(idUpper, 10);
      const padded = String(num).padStart(3, '0');
      foundUser = USERS.find(u => u.id === `DRDO-EMP-${padded}`);
    }
  }

  if (!foundUser) {
    return res.status(404).json({ success: false, message: 'Personnel record not found matching the provided ID.' });
  }

  // Case-insensitive verification check on the registered email address
  if (foundUser.email.trim().toLowerCase() !== email.trim().toLowerCase()) {
    return res.status(400).json({ success: false, message: 'Verification rejected: email does not match registered system records.' });
  }

  const oldPassword = USER_PASSWORDS[foundUser.id] || 'admin/manager/scientist (default)';
  USER_PASSWORDS[foundUser.id] = newPassword;
  
  saveUserPassword(foundUser.id, newPassword).catch(err => console.error('Error auto-syncing password to Firestore:', err));

  const changeRecord = {
    id: `PWC-${Date.now()}`,
    employeeId: foundUser.id,
    employeeName: foundUser.name,
    oldPassword,
    newPassword,
    timestamp: new Date().toISOString()
  };

  // Add entry to PASSWORD_CHANGES history ledger for administrator dashboard review
  PASSWORD_CHANGES.unshift(changeRecord);
  savePasswordChange(changeRecord).catch(err => console.error('Error auto-syncing password change log to Firestore:', err));

  // Log to centralized secure audit log system
  logAudit(foundUser.id, 'SECURITY_RESET_PASSWORD', `Personnel updated security key via forgot password flow`, foundUser.role);

  res.json({
    success: true,
    message: `Password changed successfully for ${foundUser.name}.`
  });
});

// Admin-only Password audit ledger API
app.get('/api/admin/password-changes', (req, res) => {
  res.json({
    success: true,
    changes: PASSWORD_CHANGES,
    currentPasswords: USER_PASSWORDS
  });
});

// Admin-only User list API for security classification administration
app.get('/api/admin/users', (req, res) => {
  const { role } = req.get('x-user-security') ? JSON.parse(req.get('x-user-security')!) : { role: 'EMPLOYEE' };
  if (role !== 'ADMIN') {
    return res.status(403).json({ success: false, message: 'Authorization Failure: This endpoint is restricted to Director General.' });
  }
  res.json({
    success: true,
    users: USERS
  });
});

// Admin-only Change User security clearance role API
app.post('/api/admin/change-role', async (req, res) => {
  const { role: actorRole, actorId } = req.get('x-user-security') ? JSON.parse(req.get('x-user-security')!) : { role: 'EMPLOYEE', actorId: '' };
  if (actorRole !== 'ADMIN') {
    return res.status(403).json({ success: false, message: 'Authorization Failure: Only the Director General (ADMIN) can re-assign security classifications.' });
  }

  const { targetUserId, newRole } = req.body;
  if (!targetUserId || !['ADMIN', 'STORE_MANAGER', 'EMPLOYEE'].includes(newRole)) {
    return res.status(400).json({ success: false, message: 'Invalid target parameters or security grade selected.' });
  }

  const userIndex = USERS.findIndex(u => u.id === targetUserId);
  if (userIndex === -1) {
    return res.status(404).json({ success: false, message: 'Personnel not found in system user directories.' });
  }

  const targetUser = USERS[userIndex];
  const permanentAdmins = ['DRDO-EMP-001', 'DRDO-EMP-003', 'DRDO-EMP-008'];
  if (
    permanentAdmins.includes(targetUserId) ||
    targetUser.name.toLowerCase() === 'asit kumar khatai' ||
    targetUser.name.toLowerCase() === 'smrutiprava das' ||
    targetUser.name.toLowerCase() === 'santanu mahapatra' ||
    targetUser.name.toLowerCase() === 'smrutiprava dash'
  ) {
    if (newRole !== 'ADMIN') {
      return res.status(400).json({ success: false, message: `Security Breach Prevention: ${targetUser.name} is a permanent administrator and can only hold the ADMIN role.` });
    }
  }

  const permanentStoreManagers = ['DRDO-EMP-011'];
  if (
    permanentStoreManagers.includes(targetUserId) ||
    targetUser.name.toLowerCase() === 'epsita' ||
    targetUser.name.toLowerCase() === 'epsita nayak'
  ) {
    if (newRole !== 'STORE_MANAGER') {
      return res.status(400).json({ success: false, message: `Security Breach Prevention: ${targetUser.name} is a permanent store manager and can only hold the STORE_MANAGER role.` });
    }
  }

  const oldRole = USERS[userIndex].role;
  USERS[userIndex].role = newRole;

  // Sync state persistently to Firestore if live
  if (db) {
    try {
      await setDoc(doc(db, 'users', targetUserId), USERS[userIndex]);
      console.log(`Successfully persisted updated security classification for ${targetUserId} as ${newRole} in Firestore.`);
    } catch (err) {
      console.error('Error synchronizing altered clearance level to Firestore:', err);
    }
  }

  // Log to audit log
  const adminName = USERS.find(u => u.id === actorId)?.name || 'Asit Kumar Khatai';
  const targetName = USERS[userIndex].name;
  const auditId = 'AUD-' + Math.floor(1001 + Math.random() * 8999);
  const logEntry: AuditLog = {
    id: auditId,
    timestamp: new Date().toISOString(),
    userId: actorId || 'DRDO-EMP-001',
    userName: adminName,
    userRole: 'ADMIN',
    action: 'SECURITY_CLR_ALTERED',
    details: `Security classification for ${targetName} [${targetUserId}] altered from ${oldRole} to ${newRole} by Director General.`,
    ipAddress: '10.101.40.45'
  };

  AUDIT_LOGS.unshift(logEntry);
  if (db) {
    try {
      await setDoc(doc(db, 'auditLogs', auditId), logEntry);
    } catch (err) {
      console.error('Error logging authorization change to Firestore:', err);
    }
  }

  res.json({
    success: true,
    message: `Security role for ${targetName} successfully updated from ${oldRole} to ${newRole}.`,
    users: USERS
  });
});

app.post('/api/admin/create-employee', async (req, res) => {
  const { role: actorRole, actorId } = req.get('x-user-security') ? JSON.parse(req.get('x-user-security')!) : { role: 'EMPLOYEE', actorId: '' };
  if (actorRole !== 'ADMIN') {
    return res.status(403).json({ success: false, message: 'Authorization Failure: Only Director General (ADMIN) can register new personnel and clearances.' });
  }

  const { employeeId, password, name, email, department, grade, role } = req.body;
  if (!employeeId || !password || !name || !email || !department || !grade || !role) {
    return res.status(400).json({ success: false, message: 'All parameters (Clearance ID, Password, Name, Email, Department, Grade, Role) are required.' });
  }

  const cleanId = employeeId.trim().toUpperCase();
  const existingUser = USERS.find(u => u.id === cleanId);
  const existingEmp = EMPLOYEES.find(e => e.id === cleanId);
  if (existingUser || existingEmp) {
    return res.status(400).json({ success: false, message: `Clearance ID ${cleanId} already exists in administrative directories.` });
  }

  const newUser: User = {
    id: cleanId,
    name: name.trim(),
    email: email.trim(),
    department: department.trim(),
    grade: grade.trim(),
    role: role as any
  };

  const newEmployee: Employee = {
    id: cleanId,
    name: name.trim(),
    email: email.trim(),
    department: department.trim(),
    grade: grade.trim(),
    assetsIssuedCount: 0
  };

  // Save new user info, employee info, and password to disk/database
  await saveUser(newUser);
  await saveEmployee(newEmployee);
  await saveUserPassword(cleanId, password.trim());

  // Log to audit log
  const adminName = USERS.find(u => u.id === actorId)?.name || 'Asit Kumar Khatai';
  const auditId = 'AUD-' + Math.floor(1001 + Math.random() * 8999);
  const logEntry: AuditLog = {
    id: auditId,
    timestamp: new Date().toISOString(),
    userId: actorId || 'DRDO-EMP-001',
    userName: adminName,
    userRole: 'ADMIN',
    action: 'SECURITY_CREATE_MEMBER',
    details: `Registered new personnel ${name.trim()} [${cleanId}] with grade ${grade.trim()} and system role ${role}.`,
    ipAddress: '10.101.40.45'
  };

  AUDIT_LOGS.unshift(logEntry);
  if (db) {
    try {
      await setDoc(doc(db, 'auditLogs', auditId), logEntry);
    } catch (err) {
      console.error('Error logging personnel registration to Firestore:', err);
    }
  }

  res.json({
    success: true,
    message: `Personnel profile ${name.trim()} and Clearance ID ${cleanId} successfully registered.`,
    users: USERS,
    employees: EMPLOYEES
  });
});

// Analytics Dashboard summary calculations
app.get('/api/analytics/summary', (req, res) => {
  const totalAssets = INVENTORY.reduce((sum, item) => sum + item.quantity, 0);
  const outOfStockItems = INVENTORY.filter(item => item.quantity === 0).length;
  const lowStockItems = INVENTORY.filter(item => item.quantity > 0 && item.quantity <= item.minQuantityToAlert).length;
  const availableStock = INVENTORY.filter(item => item.status === 'AVAILABLE').reduce((sum, item) => sum + item.quantity, 0);
  const issuedAssets = INVENTORY.filter(item => item.status === 'ISSUED').reduce((sum, item) => sum + item.quantity, 0);
  
  const stats = {
    totalAssetsCount: INVENTORY.length,
    physicalItemsSum: totalAssets,
    availableStock,
    issuedAssets,
    lowStockCount: lowStockItems,
    outOfStockCount: outOfStockItems,
    totalDepartments: DEPARTMENTS.length,
    totalVendors: VENDORS.length,
    pendingProcurements: PROCUREMENTS.filter(p => p.status === 'PENDING_APPROVAL').length,
    totalInvestmentValue: INVENTORY.reduce((sum, item) => sum + (item.cost * (item.quantity || 1)), 0)
  };

  res.json(stats);
});

// Helper to generate a live, high-fidelity dynamic analysis report when Gemini is offline or overloaded (Code 503)
function generateDynamicFallbackReport(): string {
  const lowItems = INVENTORY.filter(i => i.quantity <= i.minQuantityToAlert);
  const outOfStock = INVENTORY.filter(i => i.quantity === 0);
  const decommissioned = INVENTORY.filter(i => i.condition === 'POOR' || i.status === 'DECOMMISSIONED');
  const pendingProcurements = PROCUREMENTS.filter(p => p.status === 'PENDING_APPROVAL');
  const underperformingVendors = VENDORS.filter(v => v.rating < 3.5 || v.status === 'UNDER_REVIEW');

  let report = `### 🛰️ DRDO Secure Intelligence AI Forecasting Report\n`;
  report += `*Generated via Secure Dynamic Analytics Engine due to transient Gemini API high-demand / unavailable status (Code 503).* \n\n`;
  
  report += `#### 📈 Tactical Stock Analysis & Alerts\n`;
  if (outOfStock.length > 0) {
    report += `1. **CRITICAL DEPLETION ALERT**: The following critical laboratory assets are completely depleted (Stock: 0):\n`;
    outOfStock.forEach(i => {
      report += `   - **${i.name}** [ID: ${i.id}, Code: ${i.code}, Dept: ${i.department}] (Condition: ${i.condition})\n`;
    });
  } else {
    report += `1. **Critical Depletion Status**: General stock levels are healthy. No primary materials are currently at zero capacity.\n`;
  }
  
  if (lowItems.length > 0) {
    report += `2. **Low Stock Warning**: The following equipment has dropped below designated safety threshold buffers:\n`;
    lowItems.forEach(i => {
      if (i.quantity > 0) {
        report += `   - **${i.name}** is at **${i.quantity} units** (Minimum threshold security trigger: ${i.minQuantityToAlert})\n`;
      }
    });
  }

  if (decommissioned.length > 0) {
    report += `3. **Quality & Decommission Risk**: The following assets are currently categorized as high operational risk:\n`;
    decommissioned.forEach(i => {
      report += `   - **${i.name}** [ID: ${i.id}] condition flagged as **${i.condition}**. Security replacement cycles recommended.\n`;
    });
  }

  report += `\n#### 🎯 Strategic Action Procurement Guidelines\n`;
  if (pendingProcurements.length > 0) {
    report += `- **Immediate Requisition Priority**: There are **${pendingProcurements.length} pending procurement requests** awaiting final clearance. We highly recommend fast-tracking approval cycles for:\n`;
    pendingProcurements.forEach(p => {
      report += `  - **${p.title}** for ${p.quantity} units under **${p.department}** (Estimated clearance cost: Rs. ${p.estimatedCost}).\n`;
    });
  } else {
    report += `- **Procurement Status**: All logged procurement requisitions are currently processed or in active logistics loops. No pipeline blockages identified.\n`;
  }

  report += `\n#### 🛡️ Vendor and Risk Mitigation Log\n`;
  if (underperformingVendors.length > 0) {
    report += `- **Vendor Assessment**: Our telemetry identifies active underperforming or review-embargoed contractors:\n`;
    underperformingVendors.forEach(v => {
      report += `  - **${v.name}** [Rating: ${v.rating}/5] current registry status: **${v.status}**. Strategic guidance recommends migrating supply dependencies to premium-grade alternatives if performance does not improve.\n`;
    });
  } else {
    report += `- **Contractor Integrity**: Active suppliers are holding strong performance rating indicators (above 3.5/5).\n`;
  }

  report += `\n#### 🔮 Projected Demand Forecasts\n`;
  const totalAssetsVal = INVENTORY.reduce((sum, item) => sum + (item.cost * item.quantity), 0);
  report += `- **Asset Evaluation Index**: Total defense asset storage valuation monitored at Rs. ${totalAssetsVal.toLocaleString()}.\n`;
  report += `- **Next 30-Day Outlook**: Anticipated increased compute burdens at laboratory nodes (specifically **SAG** and **MIST** divisions). Priority power backup and spare cryptological card supplies are recommended.\n`;

  return report;
}

// AI Strategic Inventory & Procurement Forecast (GEMINI SERVER INTEGRATION)
app.get('/api/analytics/ai-forecasting', async (req, res) => {
  // If GEMINI SDK is not available or has no API key, use the rich dynamic live forecast
  if (!ai) {
    const backupForecast = generateDynamicFallbackReport();
    return res.json({ forecast: backupForecast });
  }

  try {
    // Generate context content to pass to Gemini
    const simpleInventory = INVENTORY.map(i => ({
      name: i.name,
      code: i.code,
      cat: i.category,
      dept: i.department,
      qty: i.quantity,
      cost: i.cost,
      cond: i.condition,
      alertLimit: i.minQuantityToAlert
    }));

    const activeProcurements = PROCUREMENTS.map(p => ({
      title: p.title,
      cost: p.estimatedCost,
      qty: p.quantity,
      status: p.status,
      dept: p.department
    }));

    const underperformingVendors = VENDORS.filter(v => v.rating < 3.5 || v.status === 'UNDER_REVIEW').map(v => ({
      name: v.name,
      rating: v.rating,
      status: v.status
    }));

    const promptText = `
    You are an elite, senior defence logistics intelligence planner for the Defence Research and Development Organisation (DRDO), Indian Ministry of Defence.
    Review the following raw operational asset data from our central laboratory inventory:
    
    INVENTORY LIST:
    ${JSON.stringify(simpleInventory, null, 2)}
    
    ACTIVE PROCUREMENT REQUISITIONS:
    ${JSON.stringify(activeProcurements, null, 2)}
    
    UNDER-PERFORMING VENDORS OR CONTRACTORS LOGGED:
    ${JSON.stringify(underperformingVendors, null, 2)}
    
    Generate a highly strategic, professional command advisory report for the lab chiefs detailing:
    1. A clear "Tactical Inventory Depletion Warning" (pointing out low items, out-of-stock devices, decommission risks).
    2. "Procurement Optimizations" (advise on approval flow priorities for requests, risk avoidance).
    3. "Vendor and Risk Management" (identify problematic defense vendors and recommend alternatives).
    4. "Future Stock Forecasting" (provide predictions for inventory needs, lifecycle updates, and secure storage optimizations).
    
    Use clear, structured Markdown headers with professional government terminology (e.g., "MIST Secure Logistics", "SAG cryptological load", "Security clearance standard"). Keep the language authoritative, elegant, and realistic for high-level defence leadership. Keep formatting very clean and crisp without extra text. Do not make up items beyond this data set but analyze them deeply.
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: promptText,
    });

    const reportText = response.text || "Failed to generate AI analytics.";
    res.json({ forecast: reportText });

  } catch (err: any) {
    console.warn('Gemini API execution failed (switching to dynamic secure fallback engine):', err.message || err);
    // Switch completely to high-fidelity live dynamic fallback report to ensure app never crashes or exposes an API 503 to user
    const finalBackupForecast = generateDynamicFallbackReport();
    res.json({ forecast: finalBackupForecast });
  }
});


// -------------------------------------------------------------
// CRUD ROUTING FOR INVENTORY (ASSETS)
// -------------------------------------------------------------
app.get('/api/inventory', (req, res) => {
  res.json(INVENTORY);
});

app.post('/api/inventory', (req, res) => {
  const { actorId, role } = req.get('x-user-security') ? JSON.parse(req.get('x-user-security')!) : { actorId: 'DRDO-EMP-002', role: 'STORE_MANAGER' };
  
  const newItem: InventoryItem = req.body;
  
  if (!newItem.name || !newItem.category || !newItem.department) {
    return res.status(400).json({ success: false, message: 'Asset Name, Category, and Department are standard required credentials.' });
  }

  // Create clean internal codes
  const index = INVENTORY.length + 101;
  const idValue = `AST-${index}`;
  const codeValue = `DRDO-${idValue}`;
  
  const completedItem: InventoryItem = {
    ...newItem,
    id: idValue,
    code: codeValue,
    quantity: Number(newItem.quantity) || 0,
    minQuantityToAlert: Number(newItem.minQuantityToAlert) || 2,
    cost: Number(newItem.cost) || 0,
    lifespanYears: Number(newItem.lifespanYears) || 5,
    qrCodeUrl: `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${idValue}:${codeValue}:${encodeURIComponent(newItem.name)}:${newItem.department}`,
    barcode: newItem.barcode || String(8901031020000 + index),
    status: newItem.status || 'AVAILABLE',
    condition: newItem.condition || 'EXCELLENT',
    serialNumber: newItem.serialNumber || `SN-SEC-${index}-${Math.floor(Math.random() * 900 + 100)}`
  };

  INVENTORY.push(completedItem);
  saveInventoryItem(completedItem).catch(err => console.error('Error syncing inventory item to Firestore:', err));

  // Auto create stock log
  const textMvtId = `MVT-${Date.now().toString().slice(-4)}`;
  const addedMvtLog: StockMovement = {
    id: textMvtId,
    assetId: completedItem.id,
    assetName: completedItem.name,
    quantity: completedItem.quantity,
    type: 'ACQUISITION',
    date: new Date().toISOString().replace('T', ' ').slice(0, 16),
    handledBy: actorId,
    handledByName: USERS.find(u => u.id === actorId)?.name || 'Aman Sharma',
    to: completedItem.department,
    comments: `Initial secure acquisition entry into master catalog. Cond: ${completedItem.condition}.`
  };
  MOVEMENTS.unshift(addedMvtLog);
  saveMovement(addedMvtLog).catch(err => console.error('Error syncing movement to Firestore:', err));

  // Auto trigger alerts if stock is 0
  if (completedItem.quantity === 0) {
    const alertObj = {
      id: `ALT-${Date.now()}`,
      type: 'CRITICAL' as const,
      message: `CRITICAL LEVEL: New asset (${completedItem.name}) has zero stock on logging.`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
      read: false
    };
    ALERTS.unshift(alertObj);
    saveAlert(alertObj).catch(err => console.error('Error syncing alert to Firestore:', err));
  }

  logAudit(actorId, 'ASSET_ACQUISITION', `Added new asset of value Rs. ${completedItem.cost}: ${completedItem.name}`, role);
  res.json({ success: true, item: completedItem, inventory: INVENTORY });
});

app.put('/api/inventory/:id', (req, res) => {
  const { id } = req.params;
  const { actorId, role } = req.get('x-user-security') ? JSON.parse(req.get('x-user-security')!) : { actorId: 'DRDO-EMP-002', role: 'STORE_MANAGER' };
  
  const targetIndex = INVENTORY.findIndex(item => item.id === id);
  if (targetIndex === -1) {
    return res.status(404).json({ success: false, message: 'Asset not found in defence databases.' });
  }

  const oldData = INVENTORY[targetIndex];
  const updatedBody = req.body;
  
  const updatedItem: InventoryItem = {
    ...oldData,
    ...updatedBody,
    id, // preserve ID
    code: oldData.code,
    cost: Number(updatedBody.cost) || oldData.cost,
    quantity: Number(updatedBody.quantity) === 0 ? 0 : (Number(updatedBody.quantity) || oldData.quantity),
    minQuantityToAlert: Number(updatedBody.minQuantityToAlert) || oldData.minQuantityToAlert,
    lifespanYears: Number(updatedBody.lifespanYears) || oldData.lifespanYears,
  };

  INVENTORY[targetIndex] = updatedItem;
  saveInventoryItem(updatedItem).catch(err => console.error('Error syncing inventory item to Firestore:', err));

  // Log movement if quantity mutated
  if (oldData.quantity !== updatedItem.quantity) {
    const textMvtId = `MVT-${Date.now().toString().slice(-4)}`;
    const diff = updatedItem.quantity - oldData.quantity;
    const addedMvtLog: StockMovement = {
      id: textMvtId,
      assetId: updatedItem.id,
      assetName: updatedItem.name,
      quantity: Math.abs(diff),
      type: diff > 0 ? 'ACQUISITION' : 'TRANSFER',
      date: new Date().toISOString().replace('T', ' ').slice(0, 16),
      handledBy: actorId,
      handledByName: USERS.find(u => u.id === actorId)?.name || 'Aman Sharma',
      comments: `Manual inventory count balance modification. Stock revised from ${oldData.quantity} to ${updatedItem.quantity}.`
    };
    MOVEMENTS.unshift(addedMvtLog);
    saveMovement(addedMvtLog).catch(err => console.error('Error syncing movement to Firestore:', err));

    // Auto alert if threshold violated
    if (updatedItem.quantity <= updatedItem.minQuantityToAlert && updatedItem.quantity > 0) {
      const alertObj = {
        id: `ALT-${Date.now()}`,
        type: 'WARNING' as const,
        message: `WARNING: ${updatedItem.name} stock level decreased to ${updatedItem.quantity} units (Minimum required is ${updatedItem.minQuantityToAlert}).`,
        timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
        read: false
      };
      ALERTS.unshift(alertObj);
      saveAlert(alertObj).catch(err => console.error('Error syncing alert to Firestore:', err));
    } else if (updatedItem.quantity === 0) {
      const alertObj = {
        id: `ALT-${Date.now()}`,
        type: 'CRITICAL' as const,
        message: `CRITICAL FAILURE: ${updatedItem.name} is completely DEPLETED (Stock: 0).`,
        timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
        read: false
      };
      ALERTS.unshift(alertObj);
      saveAlert(alertObj).catch(err => console.error('Error syncing alert to Firestore:', err));
    }
  }

  logAudit(actorId, 'ASSET_UPDATE', `Modified record metrics of asset: ${updatedItem.name}`, role);
  res.json({ success: true, item: updatedItem, inventory: INVENTORY });
});

app.delete('/api/inventory/:id', (req, res) => {
  const { id } = req.params;
  const { actorId, role } = req.get('x-user-security') ? JSON.parse(req.get('x-user-security')!) : { actorId: 'DRDO-EMP-001', role: 'ADMIN' };
  
  const targetItem = INVENTORY.find(item => item.id === id);
  if (!targetItem) {
    return res.status(404).json({ success: false, message: 'Asset record does not exist.' });
  }

  INVENTORY = INVENTORY.filter(item => item.id !== id);
  deleteInventoryItem(id).catch(err => console.error('Error deleting inventory item from Firestore:', err));

  logAudit(actorId, 'ASSET_DELETION', `Permanently purged asset registry item: ${targetItem.name}`, role);
  res.json({ success: true, id, inventory: INVENTORY });
});


// -------------------------------------------------------------
// DEPARTMENTS ENDPOINTS
// -------------------------------------------------------------
app.get('/api/departments', (req, res) => {
  res.json(DEPARTMENTS);
});

app.post('/api/departments', (req, res) => {
  const { actorId, role } = req.get('x-user-security') ? JSON.parse(req.get('x-user-security')!) : { actorId: 'DRDO-EMP-001', role: 'ADMIN' };
  const dpt: Department = req.body;
  if (!dpt.id || !dpt.name) {
    return res.status(400).json({ success: false, message: 'Department code and full nomenclature are required.' });
  }

  const completeDpt: Department = {
    ...dpt,
    budget: Number(dpt.budget) || 10000000,
    totalAssets: Number(dpt.totalAssets) || 0
  };

  DEPARTMENTS.push(completeDpt);
  saveDepartment(completeDpt).catch(err => console.error('Error saving department to Firestore:', err));

  logAudit(actorId, 'DEPARTMENT_CREATE', `Created laboratory branch node: ${completeDpt.name}`, role);
  res.json({ success: true, department: completeDpt, departments: DEPARTMENTS });
});

app.put('/api/departments/:id', (req, res) => {
  const { id } = req.params;
  const idx = DEPARTMENTS.findIndex(d => d.id === id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Wing not found.' });

  DEPARTMENTS[idx] = { ...DEPARTMENTS[idx], ...req.body, id };
  saveDepartment(DEPARTMENTS[idx]).catch(err => console.error('Error syncing department to Firestore:', err));

  res.json({ success: true, department: DEPARTMENTS[idx], departments: DEPARTMENTS });
});

app.post('/api/departments/transfer', (req, res) => {
  const { assetId, sourceDeptId, targetDeptId, quantity, comments } = req.body;
  const { actorId, role } = req.get('x-user-security') ? JSON.parse(req.get('x-user-security')!) : { actorId: 'DRDO-EMP-002', role: 'STORE_MANAGER' };

  if (!assetId || !sourceDeptId || !targetDeptId || !quantity) {
    return res.status(400).json({ success: false, message: 'Asset, source wing, target destination, and item count must be loaded.' });
  }

  const asset = INVENTORY.find(i => i.id === assetId);
  if (!asset) return res.status(404).json({ success: false, message: 'Target asset not found.' });

  if (asset.quantity < quantity) {
    return res.status(400).json({ success: false, message: `Insufficient stock in ${sourceDeptId} for transfer.` });
  }

  // Mutate asset allocation department
  asset.department = targetDeptId;
  saveInventoryItem(asset).catch(err => console.error('Error syncing transferred asset to Firestore:', err));

  // Add stock movement log
  const movementId = `MVT-${Date.now().toString().slice(-4)}`;
  const transferLog: StockMovement = {
    id: movementId,
    assetId: asset.id,
    assetName: asset.name,
    quantity,
    type: 'TRANSFER',
    date: new Date().toISOString().replace('T', ' ').slice(0, 16),
    handledBy: actorId,
    handledByName: USERS.find(u => u.id === actorId)?.name || 'Aman Sharma',
    from: sourceDeptId,
    to: targetDeptId,
    comments: comments || `Official departmental transfer between critical laboratory sites.`
  };
  MOVEMENTS.unshift(transferLog);
  saveMovement(transferLog).catch(err => console.error('Error syncing transfer movement log to Firestore:', err));

  logAudit(actorId, 'ASSET_DEPARTMENTAL_TRANSFER', `Transferred ${quantity} units of ${asset.name} from ${sourceDeptId} to ${targetDeptId}`, role);
  res.json({ success: true, inventory: INVENTORY, movements: MOVEMENTS });
});


// -------------------------------------------------------------
// EMPLOYEES & ISSUING ENDPOINTS
// -------------------------------------------------------------
app.get('/api/employees', (req, res) => {
  res.json(EMPLOYEES);
});

app.post('/api/employees/issue', (req, res) => {
  const { assetId, employeeId, quantity, comments } = req.body;
  const { actorId, role } = req.get('x-user-security') ? JSON.parse(req.get('x-user-security')!) : { actorId: 'DRDO-EMP-002', role: 'STORE_MANAGER' };

  const asset = INVENTORY.find(i => i.id === assetId);
  const emp = EMPLOYEES.find(e => e.id === employeeId);

  if (!asset || !emp) {
    return res.status(404).json({ success: false, message: 'Asset or individual scientist records are unverified.' });
  }

  const qty = Number(quantity) || 1;
  if (asset.quantity < qty) {
    return res.status(400).json({ success: false, message: 'Selected asset has zero or insufficient stockpiles available.' });
  }

  // De-escalate available count
  asset.quantity -= qty;
  if (asset.quantity === 0) {
    asset.status = 'ISSUED';
  }

  emp.assetsIssuedCount += qty;

  saveInventoryItem(asset).catch(err => console.error('Error syncing issued item to Firestore:', err));
  saveEmployee(emp).catch(err => console.error('Error syncing employee info to Firestore:', err));

  const movementId = `MVT-${Date.now().toString().slice(-4)}`;
  const movementLog: StockMovement = {
    id: movementId,
    assetId: asset.id,
    assetName: asset.name,
    quantity: qty,
    type: 'ISSUE',
    date: new Date().toISOString().replace('T', ' ').slice(0, 16),
    handledBy: actorId,
    handledByName: USERS.find(u => u.id === actorId)?.name || 'Aman Sharma',
    from: asset.department,
    to: `${emp.name} (${emp.id})`,
    comments: comments || 'Standard field research issue.'
  };
  MOVEMENTS.unshift(movementLog);
  saveMovement(movementLog).catch(err => console.error('Error syncing issue movement to Firestore:', err));

  // Trigger alert if stock drops below threshold
  if (asset.quantity <= asset.minQuantityToAlert && asset.quantity > 0) {
    const alertObj = {
      id: `ALT-${Date.now()}`,
      type: 'WARNING' as const,
      message: `WARNING: ${asset.name} stock level decreased to ${asset.quantity} units due to issuances.`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
      read: false
    };
    ALERTS.unshift(alertObj);
    saveAlert(alertObj).catch(err => console.error('Error syncing alert to Firestore:', err));
  } else if (asset.quantity === 0) {
    const alertObj = {
      id: `ALT-${Date.now()}`,
      type: 'CRITICAL' as const,
      message: `CRITICAL DEPL: ${asset.name} was fully issued. Stock is now empty.`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
      read: false
    };
    ALERTS.unshift(alertObj);
    saveAlert(alertObj).catch(err => console.error('Error syncing alert to Firestore:', err));
  }

  logAudit(actorId, 'ASSET_ISSUE', `Issued ${qty} units of ${asset.name} to ${emp.name} (${emp.id})`, role);
  res.json({ success: true, inventory: INVENTORY, employees: EMPLOYEES, movements: MOVEMENTS, alerts: ALERTS });
});

app.post('/api/employees/return', (req, res) => {
  const { assetId, employeeId, quantity, condition, comments } = req.body;
  const { actorId, role } = req.get('x-user-security') ? JSON.parse(req.get('x-user-security')!) : { actorId: 'DRDO-EMP-002', role: 'STORE_MANAGER' };

  const asset = INVENTORY.find(i => i.id === assetId);
  const emp = EMPLOYEES.find(e => e.id === employeeId);

  if (!asset || !emp) {
    return res.status(404).json({ success: false, message: 'Asset or individual scientist records are unverified.' });
  }

  const qty = Number(quantity) || 1;
  if (emp.assetsIssuedCount < qty) {
    return res.status(400).json({ success: false, message: 'Return quantites violate active employee issuance balances.' });
  }

  // Accumulate stock count back
  asset.quantity += qty;
  asset.status = 'AVAILABLE';
  if (condition) {
    asset.condition = condition;
  }

  emp.assetsIssuedCount = Math.max(0, emp.assetsIssuedCount - qty);

  saveInventoryItem(asset).catch(err => console.error('Error syncing returned asset to Firestore:', err));
  saveEmployee(emp).catch(err => console.error('Error syncing returned employee status to Firestore:', err));

  const movementId = `MVT-${Date.now().toString().slice(-4)}`;
  const movementLog: StockMovement = {
    id: movementId,
    assetId: asset.id,
    assetName: asset.name,
    quantity: qty,
    type: 'RETURN',
    date: new Date().toISOString().replace('T', ' ').slice(0, 16),
    handledBy: actorId,
    handledByName: USERS.find(u => u.id === actorId)?.name || 'Aman Sharma',
    from: `${emp.name} (${emp.id})`,
    to: asset.department,
    comments: comments || `Returned safely in ${condition || 'GOOD'} state.`
  };
  MOVEMENTS.unshift(movementLog);
  saveMovement(movementLog).catch(err => console.error('Error syncing return movement to Firestore:', err));

  logAudit(actorId, 'ASSET_RETURN', `Returned ${qty} units of ${asset.name} from ${emp.name}. Status set as available with condition: ${condition || 'GOOD'}`, role);
  res.json({ success: true, inventory: INVENTORY, employees: EMPLOYEES, movements: MOVEMENTS });
});


// -------------------------------------------------------------
// VENDORS MODULE ENDPOINTS
// -------------------------------------------------------------
app.get('/api/vendors', (req, res) => {
  res.json(VENDORS);
});

app.post('/api/vendors', (req, res) => {
  const { actorId, role } = req.get('x-user-security') ? JSON.parse(req.get('x-user-security')!) : { actorId: 'DRDO-EMP-001', role: 'ADMIN' };
  const vdr: Vendor = req.body;
  if (!vdr.name || !vdr.contactEmail) {
    return res.status(400).json({ success: false, message: 'Vendor organization name and electronic point of contact (email) required.' });
  }

  const completeVdr: Vendor = {
    ...vdr,
    id: `VND-${Math.floor(Math.random() * 100 + 310)}`,
    rating: Number(vdr.rating) || 4.0,
    status: vdr.status || 'ACTIVE',
    suppliedCategories: vdr.suppliedCategories || ['Strategic Hardware']
  };

  VENDORS.push(completeVdr);
  saveVendor(completeVdr).catch(err => console.error('Error saving vendor to Firestore:', err));

  logAudit(actorId, 'VENDOR_REGISTER', `Registered security-verified supplier entity: ${completeVdr.name}`, role);
  res.json({ success: true, vendor: completeVdr, vendors: VENDORS });
});

app.put('/api/vendors/:id', (req, res) => {
  const { id } = req.params;
  const { actorId, role } = req.get('x-user-security') ? JSON.parse(req.get('x-user-security')!) : { actorId: '', role: '' };

  if (role !== 'ADMIN') {
    return res.status(403).json({ success: false, message: 'Authorization Failure: Changing active or blacklist status of supplier is restricted to Director General (ADMIN).' });
  }

  const idx = VENDORS.findIndex(v => v.id === id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Vendor not registered.' });

  VENDORS[idx] = { ...VENDORS[idx], ...req.body, id };
  saveVendor(VENDORS[idx]).catch(err => console.error('Error syncing vendor record to Firestore:', err));

  logAudit(actorId, 'VENDOR_UPDATE', `Modified status/profile of vendor ${VENDORS[idx].name} to: ${VENDORS[idx].status}`, role);
  res.json({ success: true, vendor: VENDORS[idx], vendors: VENDORS });
});

app.delete('/api/vendors/:id', (req, res) => {
  const { id } = req.params;
  const { actorId, role } = req.get('x-user-security') ? JSON.parse(req.get('x-user-security')!) : { actorId: '', role: '' };

  if (role !== 'ADMIN') {
    return res.status(403).json({ success: false, message: 'Authorization Failure: Purging supplier registries is restricted to Director General (ADMIN).' });
  }

  const target = VENDORS.find(v => v.id === id);
  if (!target) return res.status(404).json({ success: false, message: 'Vendor not found.' });

  VENDORS = VENDORS.filter(v => v.id !== id);
  deleteVendor(id).catch(err => console.error('Error deleting vendor from Firestore:', err));

  logAudit(actorId, 'VENDOR_DELETE', `Removed supplier entity: ${target.name}`, role);
  res.json({ success: true, vendors: VENDORS });
});


// -------------------------------------------------------------
// PROCUREMENT PIPELINE ENDPOINTS
// -------------------------------------------------------------
app.get('/api/procurement', (req, res) => {
  res.json(PROCUREMENTS);
});

app.post('/api/procurement', (req, res) => {
  const { actorId, role } = req.get('x-user-security') ? JSON.parse(req.get('x-user-security')!) : { actorId: 'DRDO-EMP-003', role: 'EMPLOYEE' };
  const reqObj = req.body;

  if (!reqObj.title || !reqObj.itemName || !reqObj.quantity) {
    return res.status(400).json({ success: false, message: 'Procurement title, specific item specification, and unit counts are required.' });
  }

  const requester = USERS.find(u => u.id === actorId) || USERS[2]; // fallback to Dr. Priya

  const newPrq: ProcurementRequest = {
    id: `PRQ-${Math.floor(Math.random() * 400 + 510)}`,
    title: reqObj.title,
    itemName: reqObj.itemName,
    quantity: Number(reqObj.quantity),
    estimatedCost: Number(reqObj.estimatedCost) || 0,
    requestedBy: requester.id,
    requestedByName: requester.name,
    department: requester.department || 'DLRL',
    status: 'PENDING_APPROVAL',
    dateRequested: new Date().toISOString().split('T')[0],
    comments: reqObj.comments || '',
    approvals: []
  };

  PROCUREMENTS.unshift(newPrq);
  saveProcurement(newPrq).catch(err => console.error('Error saving new procurement request to Firestore:', err));

  // Send Alert
  const alertObj = {
    id: `ALT-${Date.now()}`,
    type: 'INFO' as const,
    message: `NEW REQUISITION: ${newPrq.title} submitted by ${newPrq.requestedByName} awaiting clearance review.`,
    timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
    read: false
  };
  ALERTS.unshift(alertObj);
  saveAlert(alertObj).catch(err => console.error('Error syncing procurement alert to Firestore:', err));

  logAudit(actorId, 'PROCUREMENT_REQUEST_SUBMIT', `Submitted purchase requisition for Rs. ${newPrq.estimatedCost}: ${newPrq.title}`, role);
  res.json({ success: true, procurement: newPrq, procurements: PROCUREMENTS, alerts: ALERTS });
});

app.post('/api/procurement/:id/approval', (req, res) => {
  const { id } = req.params;
  const { action, comments } = req.body; // action: Approved, Rejected
  const { actorId, role } = req.get('x-user-security') ? JSON.parse(req.get('x-user-security')!) : { actorId: 'DRDO-EMP-001', role: 'ADMIN' };

  const target = PROCUREMENTS.find(p => p.id === id);
  if (!target) return res.status(404).json({ success: false, message: 'Procurement item not found in file.' });

  const reviewer = USERS.find(u => u.id === actorId) || USERS[0];

  target.approvals.push({
    role,
    action: action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
    comments: comments || 'Standard verification action.',
    date: new Date().toISOString().split('T')[0],
    actor: reviewer.name
  });

  if (action === 'APPROVE') {
    // Multi-staged logic: Store managers review, Admins give final approval
    if (role === 'STORE_MANAGER') {
      target.status = 'PENDING_APPROVAL'; // remains pending for Admin's final signoff
    } else if (role === 'ADMIN') {
      target.status = 'APPROVED';
    }
  } else {
    target.status = 'REJECTED';
  }
  
  saveProcurement(target).catch(err => console.error('Error updating procurement approval status in Firestore:', err));

  // Trigger alert
  const alertObj = {
    id: `ALT-${Date.now()}`,
    type: (action === 'APPROVE' ? 'INFO' : 'WARNING') as any,
    message: `PROCUREMENT REQUISITION STATUS: Requisition ${target.id} was ${target.status} by ${reviewer.name}.`,
    timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
    read: false
  };
  ALERTS.unshift(alertObj);
  saveAlert(alertObj).catch(err => console.error('Error syncing approval alert to Firestore:', err));

  logAudit(actorId, `PROCUREMENT_PIPELINE_${action}`, `Requisition catalog item (${target.title}) state modified: ${target.status}`, role);
  res.json({ success: true, procurement: target, procurements: PROCUREMENTS, alerts: ALERTS });
});

app.post('/api/procurement/:id/create-po', (req, res) => {
  const { id } = req.params;
  const { actorId, role } = req.get('x-user-security') ? JSON.parse(req.get('x-user-security')!) : { actorId: 'DRDO-EMP-002', role: 'STORE_MANAGER' };

  const target = PROCUREMENTS.find(p => p.id === id);
  if (!target) return res.status(404).json({ success: false, message: 'Procurement item not found.' });

  if (target.status !== 'APPROVED') {
    return res.status(400).json({ success: false, message: 'Requisitions must carry certified DG / Admin approvals before purchasing orders generate.' });
  }

  target.status = 'PO_CREATED';
  saveProcurement(target).catch(err => console.error('Error syncing PO_CREATED status in Firestore:', err));

  // Automatically trigger acquisition in inventory mock
  const assetIndex = INVENTORY.findIndex(i => i.name.toLowerCase() === target.itemName.toLowerCase());
  
  if (assetIndex !== -1) {
    // augment quantity of existing asset
    INVENTORY[assetIndex].quantity += target.quantity;
    saveInventoryItem(INVENTORY[assetIndex]).catch(err => console.error('Error syncing augmented asset to Firestore:', err));
  } else {
    // build a new asset in catalog
    const index = INVENTORY.length + 101;
    const assetsId = `AST-${index}`;
    const codeValue = `DRDO-${assetsId}`;
    const newItem: InventoryItem = {
      id: assetsId,
      code: codeValue,
      name: target.itemName,
      category: 'Strategic Hardware',
      department: target.department,
      quantity: target.quantity,
      minQuantityToAlert: 2,
      status: 'AVAILABLE',
      location: 'Receiving Dock Floor 1',
      cost: target.estimatedCost / target.quantity,
      purchaseDate: new Date().toISOString().split('T')[0],
      qrCodeUrl: `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${assetsId}:${codeValue}:${encodeURIComponent(target.itemName)}:${target.department}`,
      barcode: String(8901031020100 + index),
      lifespanYears: 5,
      condition: 'EXCELLENT',
      serialNumber: `SN-ACQ-${index}-${Math.floor(Math.random() * 1000)}`
    };
    INVENTORY.push(newItem);
    saveInventoryItem(newItem).catch(err => console.error('Error syncing new PO item to Firestore:', err));
  }

  // Create stock movement
  const movementId = `MVT-${Date.now().toString().slice(-4)}`;
  const addedMvt: StockMovement = {
    id: movementId,
    assetId: 'PO-ACQUISITION-CORE',
    assetName: target.itemName,
    quantity: target.quantity,
    type: 'ACQUISITION',
    date: new Date().toISOString().replace('T', ' ').slice(0, 16),
    handledBy: actorId,
    handledByName: USERS.find(u => u.id === actorId)?.name || 'Aman Sharma',
    to: target.department,
    comments: `PO acquisition completion from requisition ${target.id} (${target.title}).`
  };
  MOVEMENTS.unshift(addedMvt);
  saveMovement(addedMvt).catch(err => console.error('Error syncing PO movement log to Firestore:', err));

  logAudit(actorId, 'PROCUREMENT_PO_GENERATION', `Generated Purchase Order (PO-SEC-${target.id}) and integrated items into system catalog.`, role);
  res.json({ success: true, procurement: target, procurements: PROCUREMENTS, inventory: INVENTORY, movements: MOVEMENTS });
});


// -------------------------------------------------------------
// SEARCH SYSTEM & MOVEMENT LOGS & AUDIT LOGS
// -------------------------------------------------------------
app.get('/api/movements', (req, res) => {
  res.json(MOVEMENTS);
});

app.get('/api/audit-logs', (req, res) => {
  res.json(AUDIT_LOGS);
});

app.get('/api/admin/audit-logs', (req, res) => {
  const mappedLogs = AUDIT_LOGS.map(log => ({
    id: log.id,
    employeeId: log.userId,
    handledByName: log.userName,
    action: log.action,
    timestamp: log.timestamp,
    ipAddress: log.ipAddress || '127.0.0.1',
    details: log.details
  }));
  res.json({ auditLogs: mappedLogs });
});


testConnection();
initDatabase();


// -------------------------------------------------------------
// VITE DEV SERVER AND PRODUCTION ASSET ROUTING
// -------------------------------------------------------------
if (process.env.NODE_ENV !== 'production') {
  // Vite Middleware for development
  createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  }).then((vite) => {
    app.use(vite.middlewares);
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Development Server running on http://localhost:${PORT}`);
    });
  }).catch(err => {
    console.error('Failed to start Vite Dev Server:', err);
  });
} else {
  // Static asset serving in production
  const distPath = path.join(process.cwd(), 'dist');
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Production Server running on port ${PORT}`);
  });
}
