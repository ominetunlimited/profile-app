/** Licensed illustrations for the hero, sign-in and sign-up screens. Decorative. */
const img = 'h-auto w-full select-none'

export function Artwork({ name, className = '' }: { name: 'desk' | 'team' | 'network'; className?: string }) {
  return (
    <figure className={`m-0 ${className}`}>
      <div className="relative">
        {name === 'network' && (
          <>
            <img src="/art/sphere-light.svg" alt="" loading="lazy" className="art-drift absolute inset-0 m-auto h-full opacity-[0.12] dark:hidden" />
            <img src="/art/sphere-dark.svg" alt="" loading="lazy" className="art-drift absolute inset-0 m-auto hidden h-full opacity-20 dark:block" />
            <div aria-hidden className="absolute inset-0 hidden dark:block" style={{ background: 'radial-gradient(closest-side, rgba(226,232,255,.82), rgba(226,232,255,.35) 70%, transparent)' }} />
          </>
        )}
        <div className="art-float relative">
          {name === 'desk' ? (
            <>
              <img src="/art/desk-light.svg" alt="" loading="lazy" className={`${img} rounded-3xl dark:hidden`} />
              <img src="/art/desk-dark.svg" alt="" loading="lazy" className={`${img} hidden rounded-3xl dark:block`} />
            </>
          ) : (
            <img src={name === 'team' ? '/art/team.webp' : '/art/network.svg'} alt="" className={img} />
          )}
        </div>
      </div>
      <figcaption className="mt-2 text-center text-[10px] text-text-2">
        Illustration: {name === 'desk' ? 'Freepik' : name === 'network' ? 'Vecteezy' : 'supplied artwork'}
      </figcaption>
    </figure>
  )
}
