"use client";
export default function AdaptationBanner({message,onApprove,onDismiss}:{message:string;onApprove():void;onDismiss():void}){
  return <div role="status" className="rounded-md border border-rust bg-white p-4">
    <p className="font-semibold">Suggested change</p><p className="mt-1 text-sm text-steel">{message}</p>
    <div className="mt-4 flex gap-3"><button className="btn" onClick={onApprove}>Approve</button><button className="btn-ghost" onClick={onDismiss}>Dismiss</button></div>
  </div>;
}
