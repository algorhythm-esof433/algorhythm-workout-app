export type Goal="hypertrophy"|"strength"|"fat_loss"|"endurance";
export type Tier="beginner"|"intermediate"|"advanced";
export type Equipment="bodyweight"|"dumbbells"|"barbell"|"cables"|"full_gym";
export interface User{id:string;email:string;onboarded:boolean}
export interface Onboarding{age:number;gender:string;heightCm:number;weightKg:number;goal:Goal;tier:Tier;equipment:Equipment[];daysPerWeek:number;disclaimerAccepted:boolean}
export interface Session{id:string;title:string;focus:"upper"|"lower"|"push"|"pull"|"legs"|"full";date:string;status:"scheduled"|"done"|"missed"}
